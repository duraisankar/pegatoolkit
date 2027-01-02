import { explain } from '#shared/core/failure.ts'
import { choice, group } from '#shared/core/settings.ts'
import { copy } from '#shared/ui/copy.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'
import { validity } from '../core/claims.ts'
import { find, MOST } from '../core/find.ts'
import { sample } from '../core/sample.ts'
import { read } from '../core/token.ts'
import { type Check, needs, type SecretForm, verify } from '../core/verify.ts'

const FAILURES = {
  moved: 'The file moved or changed on disk. Open it again.',
  full: 'The browser ran out of memory for this file. Close other tabs, then try again.',
  what: 'The file',
}

class AppState {
  /** Whether the field for a token is open. If not, the start page is. */
  open = $state(false)
  /** What was pasted or typed. */
  text = $state('')
  /** Which of the tokens in it is shown. */
  at = $state(0)
  found = $derived(find(this.text))
  token = $derived(this.found.tokens[this.at] ? read(this.found.tokens[this.at].raw) : null)
  /** Kept up to date while the page is open, as a token can expire meanwhile. */
  now = $state(Date.now())
  validity = $derived(this.token?.payload?.members ? validity(this.token.payload.members, this.now) : null)

  needs = $derived(this.token && needs(this.token))
  /** Both stay when another token is pasted, to check several with one key. */
  secret = $state('')
  form = $state<SecretForm>('text')
  key = $state('')
  /** Null while there is nothing to check with, and until a check is done. */
  check = $state.raw<Check | null>(null)
  #turn = 0

  /** Why nothing could be opened, for the start page. */
  error = $state('')
  settings = new Settings('jwt-decoder', group({}), group({ view: choice('table', 'json') }))
  layout = this.settings.layout

  put(text: string) {
    this.text = text
    this.at = 0
    this.#retry()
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
  /** Checks the signature with what is there now. An answer that comes late, for another token or key, is dropped. */
  async verify() {
    const turn = ++this.#turn
    const { token, needs, form } = this
    const key = needs?.is === 'secret' ? this.secret : this.key
    this.check = null
    if (!token || !needs || needs.is === 'nothing' || !(needs.is === 'secret' ? key : key.trim())) return
    const check = await verify(token, key, form)
    if (turn === this.#turn) this.check = check
  }
  async load(file: File) {
    this.#retry()
    try {
      // Up to four bytes for a character. `find` counts the characters.
      if (file.size > 4 * MOST) this.fail('This file is too large to hold only a token. Open it elsewhere, and paste the part that has the token.', 'open')
      else {
        this.put(await file.text())
        this.open = true
      }
    } catch (e) {
      this.fail(explain(e as Error, FAILURES), 'open')
    }
  }
  async trySample() {
    const { token, secret } = await sample(Date.now())
    this.put(token)
    this.secret = secret
    this.form = 'text'
    this.open = true
  }
  close() {
    this.put('')
    this.secret = this.key = ''
    this.form = 'text'
    this.open = false
    notices.clear()
  }
  copy = (what: string, text: string) => copy(what, () => text, { ...FAILURES, what: 'The token' })
}

export const app = new AppState()
