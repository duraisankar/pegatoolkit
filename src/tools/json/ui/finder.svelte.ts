import { find, type Found, patternOf } from '../core/find.ts'
import type { Lined } from '../core/lay.ts'

/** Lets the page do something else. */
const pause = () => new Promise((resolve) => setTimeout(resolve))

/** What the user looks for, and which match they are at. */
class Finder {
  text = $state('')
  pattern = $derived(this.text ? patternOf(this.text) : null)
  /** Null while it still looks. */
  found = $state.raw<Found | null>(null)
  at = $state(-1)
  /** The line of the match the user is at, and which one in that line it is. */
  now = $derived.by(() => {
    const lines = this.found?.lines
    if (!lines || this.at < 0) return null
    const line = lines[this.at]
    let [low, high] = [0, this.at]
    while (low < high) {
      const middle = (low + high) >> 1
      if (lines[middle] < line) low = middle + 1
      else high = middle
    }
    return { line, nth: this.at - low }
  })
  #run = 0

  async search(lined: Lined | null, text: string) {
    const mine = ++this.#run
    this.found = null
    this.at = -1
    if (!lined || !text) return
    const search = find(lined, text)
    for (;;) {
      const { done, value } = search.next()
      if (done) {
        this.found = value
        if (value.lines.length) this.at = 0
        return
      }
      await pause()
      if (mine !== this.#run) return
    }
  }
  step(by: number) {
    const count = this.found?.lines.length
    if (count) this.at = (this.at + by + count) % count
  }
}

export const finder = new Finder()
