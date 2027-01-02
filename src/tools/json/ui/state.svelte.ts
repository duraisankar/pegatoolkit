import { checkCopy, MAX_COPY } from '#shared/core/copying.ts'
import { explain } from '#shared/core/failure.ts'
import { choice, group, isFlag, one } from '#shared/core/settings.ts'
import { WorkerClient } from '#shared/core/worker.ts'
import { copy } from '#shared/ui/copy.ts'
import { download } from '#shared/ui/download.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { Opening } from '#shared/ui/opening.svelte.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'
import { Folds } from '../core/folds.ts'
import { History } from '../core/history.ts'
import { type Indent, type Laid, sizeOf, write } from '../core/lay.ts'
import { EDITABLE, EDITABLE_LINES, readText, type Result } from '../core/open.ts'
import { SAMPLE } from '../core/sample.ts'
import type { Calls, Progress } from '../workers/open.worker.ts'
import OpenWorker from '../workers/open.worker.ts?worker'

const FAILURES = {
  moved: 'The file moved or changed on disk. Open it again.',
  full: 'The browser ran out of memory for this file. Close other tabs, then try again.',
  what: 'The file',
}
export const PASTED = 'Pasted JSON'
const INDENTS = { two: '  ', four: '    ', tab: '\t' } as const
const INSTEAD = 'Save it as a file instead.'

const fits = (text: string) => text.length <= EDITABLE && text.split('\n').length <= EDITABLE_LINES

class AppState {
  /** Whether the editor is open. If not, the start page is. */
  open = $state(false)
  /** The name of the open file, or null when the text was pasted or typed. */
  name = $state<string | null>(null)
  /** Whether the text is no longer that of the file, or never was. */
  typed = $state(false)
  /** What is in the editor, or null when it is too large to edit and only shown. */
  text = $state.raw<string | null>('')
  /** Null while there is nothing to read. */
  result = $state.raw<Result | null>(null)
  /** Whether the encoding of the file was a guess. */
  guessed = $state(false)
  empty = $derived(this.text !== null && !this.text.trim())
  /** Whether there is text that nothing else has, so that it can't be replaced without asking. */
  only = $derived(this.open && this.typed && !this.empty)
  laid: Laid | null = $derived(this.result?.is === 'laid' ? this.result.laid : null)
  problem = $derived(this.result?.is === 'wrong' ? this.result.problem : null)

  opening = new Opening()
  /** Why nothing could be opened, for the start page. */
  error = $state('')
  settings = new Settings('json-formatter', group({}), group({ indent: choice('two', 'four', 'tab'), auto: one(true, isFlag) }))
  layout = this.settings.layout
  indent = $derived(INDENTS[this.layout.indent])
  /** The text as it is laid out, or null when that can't be edited. */
  formatted = $derived.by(() => {
    if (!this.laid || this.text === null || this.laid.ends.length > EDITABLE_LINES || sizeOf(this.laid, this.indent) > EDITABLE) return null
    return new TextDecoder().decode(write(this.laid, this.indent))
  })
  /** Whether the editor shows it laid out, so that its lines are those of `laid`. */
  neat = $derived(this.formatted !== null && this.formatted === this.text)

  history = new History()
  #folds = new Folds(new Uint32Array(1))
  /** Counts up when something was folded or opened. */
  #turn = $state(0)
  /** Whether something was folded. The text can't be edited then, as a part of it is not there. */
  folding = $state(false)
  /** Shown as lines to read, and not in the editor. */
  reading = $derived(this.text === null || (this.folding && this.neat))
  /** How far it is scrolled, for when the editor and the lines take turns. */
  top = 0

  get folds(): Folds {
    void this.#turn
    return this.#folds
  }
  fold(change: (folds: Folds) => void) {
    change(this.#folds)
    this.folding = this.#folds.rows < this.#folds.ends.length
    this.#turn++
  }

  #show(text: string | null, result: Result | null) {
    this.text = text
    this.result = result
    this.#folds = new Folds(result?.is === 'laid' ? result.laid.ends : new Uint32Array(1))
    this.folding = false
    this.#turn++
  }
  #retry() {
    this.error = ''
    notices.drop('open')
  }
  /** Says what went wrong: on the start page in its place, and otherwise without taking room from what is open. */
  fail(text: string, about: string) {
    if (this.open) notices.failed(text, about)
    else this.error = text
  }
  /** Takes the text that the editor has now. */
  edit(text: string) {
    this.#retry()
    this.typed = true
    try {
      this.#show(text, text.trim() ? readText(text) : null)
    } catch (e) {
      this.#show(text, null)
      this.fail(explain(e as Error, { ...FAILURES, what: 'The text' }), 'open')
    }
  }
  /** Puts another text in the editor, which can be undone. */
  put(text: string) {
    if (text === this.text) return
    this.history.change(this.text ?? '', text)
    this.edit(text)
  }
  /** Lays out the text, if it is valid. */
  format() {
    if (this.formatted !== null) this.put(this.formatted)
    else this.grow()
  }
  /** Opens the editor, still empty. */
  start = () => {
    this.clear()
    this.history.reset('')
    this.open = true
  }
  /** Opens a text in place of everything that was there. */
  async paste(text: string) {
    // So much would stop the editor, so it is read like a file.
    if (text.length > EDITABLE) return this.load(new File([text], PASTED), true)
    if (!this.open) this.start()
    this.name = null
    this.guessed = false
    this.put(text.replace(/\r\n?/g, '\n'))
    if (!fits(this.text!)) this.#show(null, this.result)
    else if (this.layout.auto) this.format()
  }
  /** Takes a text that was pasted into what is there. Whether there was room: with more the editor would stop, and what was there can't go into the view for large files, as that has no undo. */
  insert(text: string): boolean {
    const room = fits(text)
    if (room) this.put(text)
    else notices.failed(`This is too much to paste into other text: up to ${EDITABLE / 1e6} MB and ${EDITABLE_LINES.toLocaleString('en')} lines can be edited. To only see it, clear the editor first, then paste it.`, 'open')
    return room
  }
  trySample() {
    this.paste(SAMPLE)
    this.typed = false // nobody has to be warned that it is lost
  }

  /** Text that is laid out changes at once, also while something in it is folded. */
  indentBy(indent: keyof typeof INDENTS) {
    const was = this.neat
    this.layout.indent = indent
    this.settings.saveLayout()
    if (!was) return
    if (this.formatted === null) this.grow()
    else {
      this.history.change(this.text!, this.formatted)
      this.text = this.formatted
    }
  }
  /** Shows JSON that is too large to edit once it is laid out. */
  grow() {
    if (this.laid && this.formatted === null) this.#show(null, this.result)
  }

  async load(file: File, pasted = false) {
    this.#retry()
    try {
      const opened = await this.opening.run([file.name], async (told, signal) => {
        told({ size: file.size })
        const client = new WorkerClient<Calls, Progress>(new OpenWorker(), told, signal)
        try {
          return await client.ask('open', file)
        } finally {
          client.close()
        }
      })
      if (!opened) return
      this.name = pasted ? null : file.name
      this.guessed = opened.guessed
      this.top = 0
      const { text, result } = opened
      this.#show(text !== null && fits(text) ? text : null, result)
      if (this.text !== null && this.layout.auto) {
        if (this.formatted !== null) this.text = this.formatted
        else this.grow()
      }
      this.history.reset(this.text ?? '')
      this.typed = pasted
      this.open = true
    } catch (e) {
      this.fail(explain(e as Error, FAILURES), 'open')
    }
  }
  clear() {
    this.opening.cancel()
    this.name = null
    this.guessed = false
    this.#retry()
    this.top = 0
    this.typed = false
    this.#show('', null)
  }
  close() {
    this.clear()
    this.history.reset('')
    this.open = false
    notices.clear()
  }

  /** What is shown, or without any space when `minified`. */
  #size = (minified: boolean) => (minified || this.text === null ? sizeOf(this.laid!, minified ? null : this.indent) : this.text.length)
  #bytes(minified: boolean) {
    const indent: Indent = minified ? null : this.indent
    return minified || this.text === null ? write(this.laid!, indent) : new TextEncoder().encode(this.text)
  }
  copy(minified = false) {
    const make = () => {
      checkCopy(this.#size(minified), MAX_COPY, INSTEAD)
      return new TextDecoder('utf-8', { ignoreBOM: true }).decode(this.#bytes(minified))
    }
    return copy(minified ? 'the JSON, minified' : 'the JSON', make, { ...FAILURES, what: 'The JSON' })
  }
  /** For what was selected by hand. */
  tooMuch() {
    notices.failed(`This is more than the ${MAX_COPY / 1e6} MB that can be copied. ${INSTEAD}`, 'copy')
  }
  save(minified = false) {
    notices.drop('save')
    try {
      const made = new Blob([this.#bytes(minified)], { type: 'application/json' })
      const name = this.name?.replace(/\.[^.]*$/, '')
      download(made, `${name ? `${name}-` : ''}${minified ? 'minified' : 'formatted'}.json`)
    } catch (e) {
      notices.failed(explain(e as Error, { ...FAILURES, what: 'The JSON' }), 'save')
    }
  }
}

export const app = new AppState()
