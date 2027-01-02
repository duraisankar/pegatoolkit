/** Which objects and lists are folded, and the rows that are left to show. */
export class Folds {
  /** For a line that opens something, the line that closes it. 0 for others. */
  readonly ends: Uint32Array
  #folded: Uint8Array
  /** The folded lines that show, and how many lines are hidden before the row after each. */
  #at: number[] = []
  #hidden: number[] = []

  constructor(ends: Uint32Array) {
    this.ends = ends
    this.#folded = new Uint8Array(ends.length)
  }

  /** How many rows there are. */
  get rows() {
    return this.ends.length - (this.#hidden.at(-1) ?? 0)
  }
  isFolded = (line: number) => this.#folded[line] === 1

  /** How many of the folds that show come before this, by what `is` says of each. */
  #before(is: (fold: number) => boolean): number {
    let [low, high] = [0, this.#at.length]
    while (low < high) {
      const middle = (low + high) >> 1
      if (is(middle)) low = middle + 1
      else high = middle
    }
    return low
  }
  #hiddenBefore = (folds: number) => (folds ? this.#hidden[folds - 1] : 0)

  /** The line that a row shows. */
  lineOf(row: number): number {
    return row + this.#hiddenBefore(this.#before((f) => this.#at[f] - this.#hiddenBefore(f) < row))
  }
  /** The row that shows a line, or the fold that hides it. */
  rowOf(line: number): number {
    const folds = this.#before((f) => this.#at[f] < line)
    const last = this.#at[folds - 1]
    if (folds && this.ends[last] >= line) return last - this.#hiddenBefore(folds - 1)
    return line - this.#hiddenBefore(folds)
  }

  toggle(line: number) {
    this.#folded[line] ^= 1
    this.#settle()
  }
  /** Folds everything but what is outermost, or opens everything. */
  all(folded: boolean) {
    this.#folded = folded ? Uint8Array.from(this.ends, (end, line) => (line && end ? 1 : 0)) : new Uint8Array(this.ends.length)
    this.#settle()
  }
  /** Opens whatever hides a line. */
  reveal(line: number) {
    if (this.lineOf(this.rowOf(line)) === line) return
    for (let at = 0; at < line; ) {
      if (this.ends[at] < line) at = (this.ends[at] || at) + 1
      else this.#folded[at++] = 0
    }
    this.#settle()
  }
  #settle() {
    this.#at = []
    this.#hidden = []
    let hidden = 0
    for (let line = 0; line < this.ends.length; line++) {
      if (!this.#folded[line]) continue
      this.#at.push(line)
      hidden += this.ends[line] - line
      this.#hidden.push(hidden)
      line = this.ends[line]
    }
  }

  /** How many values are right inside what a line opens. */
  count(line: number): number {
    let n = 0
    for (let at = line + 1; at < this.ends[line]; at = (this.ends[at] || at) + 1) n++
    return n
  }
}
