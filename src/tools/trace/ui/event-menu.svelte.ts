import { tick } from 'svelte'
import type { Trace } from '../core/trace.ts'

/** The key press that asks for a context menu: the menu key, or Shift+F10. */
export const isMenuKey = (e: KeyboardEvent) => e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')

/** The right-click menu of an event. One serves every view, since rows come and go while scrolling. */
class EventMenu {
  at = $state.raw<{ t: Trace; row: number; x: number; y: number } | null>(null)

  /** Opens at the pointer, in place of the browser's own menu. */
  open(e: MouseEvent, t: Trace, row: number) {
    e.preventDefault()
    const at = { t, row, x: e.clientX, y: e.clientY }
    // A Mac sends this while the button is still down, and letting go would close the menu again.
    if (e.buttons === 0) this.at = at
    else addEventListener('pointerup', () => setTimeout(() => (this.at = at)), { once: true })
  }

  /** Opens below a place on the page, for the keyboard. Waits for a row that is only now scrolled into view. */
  async openAt(e: KeyboardEvent, t: Trace, row: number, place: () => { x: number; y: number }) {
    e.preventDefault()
    await tick()
    this.at = { t, row, ...place() }
  }
}
export const eventMenu = new EventMenu()

/** Where to open the menu for a row of a list: near the start of the row. */
export function below(id: string, box: HTMLElement) {
  const r = (document.getElementById(id) ?? box).getBoundingClientRect()
  return { x: box.getBoundingClientRect().left + 24, y: Math.min(r.bottom, innerHeight) }
}
