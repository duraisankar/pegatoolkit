import { group, type Kind, read, same, write } from '../core/settings.ts'

/** The settings of a tool that stay in this browser. Only how things are shown, never anything from a file. */
export class Settings<D extends object, L extends object> {
  /** How the contents of a file are shown. Kept once the user saves it. */
  display: D
  /** The room that parts of the page take, and which are open. Kept by itself. */
  layout: L
  /** What `display` was when it was read or saved. */
  #saved: D
  /** Whether `display` has something to save. */
  changed: boolean
  /** What the browser refused to store. */
  #refused: D | null = $state.raw(null)
  /** Whether it refused `display` as it is now. */
  failed: boolean
  #key: string
  #kind: Kind<{ display: D; layout: L }>

  constructor(key: string, display: Kind<D>, layout: Kind<L>) {
    this.#key = key
    this.#kind = group({ display, layout })
    const stored = read(this.#stored(), this.#kind)
    this.display = $state(stored.display)
    this.layout = $state(stored.layout)
    this.#saved = $state.raw($state.snapshot(this.display) as D)
    this.changed = $derived(!same(this.display, this.#saved))
    this.failed = $derived(same(this.display, this.#refused))
  }

  save() {
    const now = $state.snapshot(this.display) as D
    const stored = this.#store('display', now)
    this.#refused = stored ? null : now
    if (stored) this.#saved = now
  }
  /** Storage may be blocked or full; the layout then lasts until the page closes. */
  saveLayout() {
    this.#store('layout', $state.snapshot(this.layout) as L)
  }

  #stored(): string | null {
    try {
      return localStorage.getItem(this.#key)
    } catch {
      return null
    }
  }
  /** Replaces one part of what is stored now, as another tab may have saved the other. */
  #store(part: 'display' | 'layout', value: D | L): boolean {
    try {
      localStorage.setItem(this.#key, write(this.#stored(), this.#kind, part, value))
      return true
    } catch {
      return false
    }
  }
}
