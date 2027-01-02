/**
 * The texts that the editor had before and after it was changed at once, such
 * as by laying it out. The browser can undo such a change too, but takes
 * seconds to make it. What is typed in between is left to the browser.
 */
const MOST = 20

export class History {
  #texts: string[] = ['']
  #at = 0

  reset(text: string) {
    this.#texts = [text]
    this.#at = 0
  }
  /** Notes that one text takes the place of another. */
  change(before: string, after: string) {
    this.typed()
    for (const text of [before, after]) if (text !== this.#texts.at(-1)) this.#texts.push(text)
    this.#texts = this.#texts.slice(-MOST)
    this.#at = this.#texts.length - 1
  }
  /** After typing there is nothing to do again. */
  typed() {
    this.#texts.length = this.#at + 1
  }
  /** The text to go to from this one: -1 is for undo and 1 for redo. Null when the browser has to, as something was typed since, or there is none. */
  step(by: -1 | 1, now: string): string | null {
    if (now !== this.#texts[this.#at] || this.#texts[this.#at + by] === undefined) return null
    return this.#texts[(this.#at += by)]
  }
}
