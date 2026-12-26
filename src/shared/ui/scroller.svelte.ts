export const ROW = 26
export const HEAD = 30
// Chrome and Edge cap element height near 33M px, or a quarter of that on a sharp
// screen that is zoomed in. Past this the scrollbar covers the list
// proportionally, and the wheel moves by real pixels.
const MAX = 8_000_000

/** Scrolling for a list of fixed-height rows of which only a few are drawn. */
export class Scroller {
  box!: HTMLDivElement
  /** Height of the scrolling box, header included. */
  height = $state(600)
  /** The element's scrollTop, and the true pixel offset into the full list. */
  scroll = $state(0)
  top = $state(0)
  #count: () => number
  #covered: () => number

  view = $derived(Math.max(0, this.height - HEAD))
  full = $derived.by(() => this.#count() * ROW)
  spacer = $derived(Math.min(this.full, MAX))
  ratio = $derived(this.spacer > this.view && this.full > this.spacer ? (this.full - this.view) / (this.spacer - this.view) : 1)
  /** The rows to draw: from (inclusive) and to (exclusive). */
  first = $derived(Math.max(0, Math.floor(this.top / ROW) - 4))
  last = $derived(Math.ceil((this.top + this.view) / ROW) + 4)
  /** Rows in one page, for the Page keys. */
  page = $derived(Math.max(1, Math.floor(this.view / ROW) - 1))
  /** Where the drawn rows go inside the spacer. */
  shift = $derived(this.scroll + this.first * ROW - this.top)

  /** `covered` is the height, at the top of the list, of what is drawn over the rows there. */
  constructor(count: () => number, covered = () => 0) {
    this.#count = count
    this.#covered = covered
  }

  onscroll = () => {
    // Ignore the echo of our own scrollTo, which would lose sub-pixel position.
    if (Math.abs(this.box.scrollTop - this.top / this.ratio) > 1) this.top = this.box.scrollTop * this.ratio
    this.scroll = this.box.scrollTop
  }
  scrollTo(y: number) {
    this.top = Math.max(0, Math.min(y, this.full - this.view))
    this.box.scrollTop = this.top / this.ratio
    this.scroll = this.box.scrollTop
  }
  /** Scrolls just enough to show the row at this position. */
  show(at: number) {
    const y = at * ROW
    const covered = this.#covered()
    if (y < this.top + covered) this.scrollTo(y - covered)
    else if (y + ROW > this.top + this.view) this.scrollTo(y + ROW - this.view)
  }
  /** Brings a row that is out of view to the upper third, once the list is drawn. */
  jump(at: number) {
    const y = at * ROW
    requestAnimationFrame(() => {
      if (y < this.top + this.#covered() || y + ROW > this.top + this.view) this.scrollTo(y - this.view / 3)
    })
  }
  /** A shorter list can leave the offset past its end. */
  settle() {
    if (this.top > Math.max(0, this.full - this.view)) this.scrollTo(this.full - this.view)
  }
  /** The row that a key goes to from the one at `at`, which is -1 for none. Undefined for other keys. */
  goal(key: string, at: number): number | undefined {
    const end = this.#count() - 1
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + this.page, PageUp: at - this.page, Home: 0, End: end }[key]
    return to === undefined ? undefined : Math.max(0, Math.min(end, to))
  }
  /** Listens to the wheel on an element, in a way that may keep the browser from scrolling. */
  wheel = (handle: (e: WheelEvent) => void = this.onwheel) => (node: HTMLElement) => {
    node.addEventListener('wheel', handle, { passive: false })
    return () => node.removeEventListener('wheel', handle)
  }
  onwheel = (e: WheelEvent) => {
    if (this.ratio === 1 || e.ctrlKey || e.shiftKey || e.deltaY === 0) return
    e.preventDefault()
    this.scrollTo(this.top + e.deltaY * (e.deltaMode === 1 ? ROW : e.deltaMode === 2 ? this.view : 1))
    this.box.scrollLeft += e.deltaX
  }
}
