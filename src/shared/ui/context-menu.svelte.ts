import { tick } from 'svelte'
import type { IconName } from './Icon.svelte'

/** An option of a right-click menu. */
export interface Action {
  label: string
  icon: IconName
  run: () => void
  /** The shortcut that does the same. */
  key?: string
  disabled?: boolean
}

/** The key press that asks for a context menu: the menu key, or Shift+F10. */
export const isMenuKey = (e: KeyboardEvent) => e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')

/** What a right-click menu is open for, and where. One serves a whole list, since rows come and go while scrolling. */
export class ContextMenu<T> {
  at = $state.raw<{ on: T; x: number; y: number } | null>(null)
  /** Counts the times it was asked for, to know the newest. */
  #turn = 0

  /** Opens at the pointer, in place of the browser's own menu. What it is for may still have to be looked up; null opens nothing. */
  async open(e: MouseEvent, on: T | Promise<T | null>) {
    e.preventDefault()
    const { clientX: x, clientY: y } = e
    // A Mac sends this while the button is still down, and letting go would close the menu again.
    const up = e.buttons === 0 ? null : new Promise<void>((done) => addEventListener('pointerup', () => setTimeout(done), { once: true }))
    await this.#show(on, () => ({ x, y }), up)
  }

  /** Opens below a place on the page, for the keyboard. Waits for a row that is only now scrolled into view. */
  async openAt(e: KeyboardEvent, on: T | Promise<T | null>, place: () => { x: number; y: number }) {
    e.preventDefault()
    await this.#show(on, place, tick())
  }

  async #show(on: T | Promise<T | null>, place: () => { x: number; y: number }, ready: Promise<void> | null) {
    const turn = ++this.#turn
    const [found] = await Promise.all([on, ready])
    if (found !== null && turn === this.#turn) this.at = { on: found, ...place() }
  }
}

/** Where to open the menu for a row of a list: near the start of the row. */
export function below(id: string, box: HTMLElement) {
  const r = (document.getElementById(id) ?? box).getBoundingClientRect()
  return { x: box.getBoundingClientRect().left + 24, y: Math.min(r.bottom, innerHeight) }
}
