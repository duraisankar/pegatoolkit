import { checkCopy, MAX_COPY } from '#shared/core/copying.ts'
import { explain } from '#shared/core/failure.ts'
import { choice, group } from '#shared/core/settings.ts'
import { WorkerClient } from '#shared/core/worker.ts'
import { copy } from '#shared/ui/copy.ts'
import { download } from '#shared/ui/download.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { Opening } from '#shared/ui/opening.svelte.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'
import { convertText, endingOf, looksEncoded, peek, PEEK, type Result, type Task } from '../core/convert.ts'
import { fits, lengthOf, nameOf, show, type View, viewOf } from '../core/look.ts'
import { SAMPLE } from '../core/sample.ts'
import type { Calls, Progress } from '../workers/convert.worker.ts'
import ConvertWorker from '../workers/convert.worker.ts?worker'

const FAILURES = {
  moved: 'The file moved or changed on disk. Open it again.',
  full: 'The browser ran out of memory for this file. Close other tabs, then try again.',
  what: 'The file',
}
/** More characters than that would make the field slow, so they are only converted. */
export const EDITABLE = 500_000
export const PASTED = 'Pasted text'
export type Mode = 'encode' | 'decode'

class AppState {
  /** Whether the converter is open. If not, the start page is. */
  open = $state(false)
  /** What was pasted or typed. Not used while there is a file. */
  text = $state.raw('')
  file = $state.raw<File | null>(null)
  /** How line breaks of a text are encoded. A field does not tell which ones were pasted. */
  breaks = $state<'lf' | 'crlf'>('lf')
  /** What was done by itself when the page was opened with a text or file, or null. */
  guessed = $state<Mode | null>(null)
  /** Whether the text is too long for the field. */
  long = $derived(this.file === null && this.text.length > EDITABLE)
  name = $derived(this.file?.name ?? (this.long ? PASTED : null))
  empty = $derived(this.file === null && !this.text)

  settings = new Settings('base64-converter', group({}), group({ mode: choice('encode', 'decode'), form: choice('standard', 'url', 'data', 'mime', 'pem') }))
  layout = this.settings.layout

  opening = new Opening()
  /** Why nothing could be opened, for the start page. */
  error = $state('')
  /** What the worker made of a file or long text. Null until it has. */
  #made = $state.raw<Result | null>(null)
  #sent = $derived(this.layout.mode === 'encode' && this.breaks === 'crlf' ? this.text.replace(/\n/g, '\r\n') : this.text)
  /** Null while there is nothing to show. */
  result: Result | null = $derived.by(() => {
    if (this.name !== null) return this.#made
    return this.layout.mode === 'decode' ? (this.text.trim() ? convertText(this.text, { to: 'decode' }) : null) : this.text ? convertText(this.#sent, this.#task()) : null
  })

  /** How decoded bytes are shown, when the user chose it. */
  chosen = $state<View | null>(null)
  view: View = $derived(this.chosen ?? (this.result?.is === 'decoded' ? viewOf(this.result.look) : 'utf-8'))
  /** Whether more follows what is shown. */
  cut = $derived(!!this.result && this.result.made.start.length < this.result.made.blob.size)
  /** The result as text, or its start. */
  shown = $derived(!this.result || (this.result.is === 'decoded' && this.result.problem) ? '' : show(this.result.made.start, this.view, this.cut))
  /** Of UTF-8 it is known for all bytes, and otherwise for those that are shown. */
  fits = $derived(!this.result || (this.result.is === 'decoded' && this.view === 'utf-8' ? this.result.look.utf8 : fits(this.result.made.start, this.view, this.cut)))
  /** Whether what is encoded seems to be Base64 already. Said only, as it is a guess. */
  already = $state(false)

  #task(): Task {
    const { mode, form } = this.layout
    return mode === 'decode' ? { to: 'decode' } : { to: 'encode', form, type: this.file ? this.file.type : 'text/plain;charset=utf-8' }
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
  /** Converts a file, or a text that is too long to do so with every change. Whether it was not cancelled. */
  async #convert(): Promise<boolean> {
    this.#made = null
    this.#retry()
    const file: Blob | null = this.file ?? (this.long ? new Blob([this.#sent]) : null)
    if (!file) {
      this.opening.cancel()
      return true
    }
    const made = await this.opening.run([this.name!], async (told, signal) => {
      told({ size: file.size })
      const client = new WorkerClient<Calls, Progress>(new ConvertWorker(), told, signal)
      try {
        return await client.ask('convert', file, this.#task())
      } finally {
        client.close()
      }
    })
    if (made) this.#made = made
    return made !== null
  }
  async #tryConvert() {
    try {
      await this.#convert()
    } catch (e) {
      this.fail(explain(e as Error, FAILURES), 'open')
    }
  }

  /** Takes what is in the field now. */
  edit(text: string) {
    this.guessed = null
    this.#take(text)
  }
  #take(text: string) {
    this.file = null
    this.text = text
    this.already = this.layout.mode === 'encode' && looksEncoded(text)
    void this.#tryConvert()
  }
  /** Opens the converter with nothing in it. */
  start() {
    this.clear()
    this.open = true
  }
  /** Takes a text in place of everything that was there. On the start page nobody chose what to do with it, so that is guessed, and said. */
  paste(pasted: string) {
    const text = pasted.replace(/\r\n?/g, '\n') // as the field has it
    this.chosen = null
    this.guessed = null
    if (!this.open) this.#guess(looksEncoded(text))
    this.#take(text)
    this.open = true
  }
  trySample() {
    this.paste(SAMPLE)
  }
  #guess(encoded: boolean) {
    this.layout.mode = this.guessed = encoded ? 'decode' : 'encode'
  }
  async load(file: File) {
    this.#retry()
    const before = { file: this.file, text: this.text, already: this.already, mode: this.layout.mode, guessed: this.guessed, chosen: this.chosen }
    try {
      const encoded = looksEncoded(await peek(file), file.size > PEEK)
      this.guessed = null
      if (!this.open) this.#guess(encoded)
      this.file = file
      this.text = ''
      this.chosen = null
      this.already = this.layout.mode === 'encode' && encoded
      if (await this.#convert()) this.open = true
    } catch (e) {
      const error = explain(e as Error, FAILURES)
      // What was there stays when a file can't be opened.
      this.layout.mode = before.mode
      Object.assign(this, { file: before.file, text: before.text, already: before.already, guessed: before.guessed, chosen: before.chosen })
      if (this.open && !this.empty) await this.#tryConvert()
      this.fail(error, 'open')
    }
  }

  turn(mode: Mode) {
    if (mode === this.layout.mode) return
    this.layout.mode = mode
    this.settings.saveLayout()
    this.guessed = null
    this.chosen = null
    this.already = false
    void this.#tryConvert()
  }
  write(form: typeof this.layout.form) {
    this.layout.form = form
    this.settings.saveLayout()
    void this.#tryConvert()
  }
  breakWith(breaks: typeof this.breaks) {
    this.breaks = breaks
    void this.#tryConvert()
  }

  clear() {
    this.opening.cancel()
    this.text = ''
    this.#retry()
    this.file = this.chosen = this.guessed = this.#made = null
    this.already = false
    this.breaks = 'lf'
  }
  close() {
    this.clear()
    this.open = false
    notices.clear()
  }

  /** Copies all of the result, also what is not shown. */
  async copy() {
    const { result, view } = this
    let whole = true
    const { blob } = result!.made
    const make = async () => {
      checkCopy(lengthOf(blob.size, view), MAX_COPY, 'Save it as a file instead.')
      const bytes = new Uint8Array(await blob.arrayBuffer())
      whole = result!.is === 'encoded' || fits(bytes, view)
      return show(bytes, view)
    }
    const copied = await copy(result!.is === 'encoded' ? 'the Base64' : view === 'hex' ? 'the bytes as hex' : 'the decoded text', make, { ...FAILURES, what: 'The result' })
    return copied === null || whole ? copied : notices.note(`Copied the decoded text, but some bytes are not ${nameOf(view)} and are � in it. Choose another encoding, or save it as a file to keep them.`, 'copy')
  }
  /** Saves the bytes as they are, however they are shown. */
  async save() {
    notices.drop('save')
    const result = this.result!
    try {
      if (result.is === 'encoded') return download(result.made.blob, this.file ? `${this.file.name}.base64.txt` : 'base64.txt')
      const name = this.file?.name.replace(/(?:\.(?:base64|b64|txt))+$/i, '')
      const ending = await endingOf(result)
      download(result.made.blob, !name ? `decoded.${ending}` : name.toLowerCase().endsWith(`.${ending}`) ? name : `${name}.${ending}`)
    } catch (e) {
      notices.failed(explain(e as Error, { ...FAILURES, what: 'The result' }), 'save')
    }
  }
}

export const app = new AppState()
