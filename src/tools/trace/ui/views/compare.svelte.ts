import { type Comparison, listRows, swapSides } from '../../core/compare.ts'
import { rowOf } from '../../core/filter.ts'
import type { Trace } from '../../core/trace.ts'
import type { CompareMessage } from '../../workers/compare.worker.ts'
import CompareWorker from '../../workers/compare.worker.ts?worker'
import { app, FIRST } from '../state.svelte.ts'

/** The open trace (left) next to a second one (right). */
class Compare {
  left = $state.raw<Trace | null>(null)
  right = $state.raw<Trace | null>(null)
  /** Null while the two are being lined up. */
  result = $state.raw<Comparison | null>(null)
  /** Selected row of the result, or -1. */
  at = $state(-1)
  folded = $state(false)
  #opened = $state.raw<ReadonlySet<number>>(new Set())
  #worker: Worker | null = null

  rows = $derived(this.result ? listRows(this.result, this.folded, this.#opened) : new Int32Array(0))
  /** Where the selected row is in `rows`; a folded row counts as its fold. */
  position = $derived.by(() => {
    let lo = 0
    let hi = this.rows.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      const row = this.rows[mid]
      if ((row < 0 ? ~row : row) <= this.at) lo = mid + 1
      else hi = mid
    }
    return lo - 1
  })
  /** Rows of each kind, by `Side`. */
  counts = $derived.by(() => {
    const n = [0, 0, 0, 0]
    this.result?.kind.forEach((k) => n[k]++)
    return n
  })
  differences = $derived(this.result ? this.result.blocks.length / 2 : 0)
  /** 1-based difference the selection is in, or 0. */
  current = $derived.by(() => {
    const b = this.#blocksUpTo(this.at)
    return b % 2 === 1 ? (b + 1) / 2 : 0
  })

  /** Opens a second file and compares the open trace with it. */
  open(file: File) {
    app.load(file, (t) => this.#start(app.trace!, t))
  }

  #start(left: Trace, right: Trace) {
    this.close()
    app.clearSearch()
    this.left = left
    this.right = right
    app.view = 'compare'
    const fail = (message: string) => {
      this.close()
      app.error = `The traces could not be compared (${message}).`
    }
    const worker = (this.#worker = new CompareWorker())
    worker.onerror = (e) => fail(e.message || 'out of memory')
    worker.onmessage = ({ data: m }: MessageEvent<CompareMessage>) => {
      if ('error' in m) return fail(m.error)
      this.#stop()
      this.result = m.result
      if (this.differences > 0) this.step(1)
      else this.select(0)
    }
    worker.postMessage([left, right])
  }

  #stop() {
    this.#worker?.terminate()
    this.#worker = null
  }

  close() {
    this.#stop()
    this.left = this.right = this.result = null
    this.at = -1
    this.folded = false
    this.#opened = new Set()
    if (app.view === 'compare') app.setView(FIRST)
  }

  /** Makes the right trace the open one, so the other views show it. */
  swap() {
    const { left, right, result, at } = this
    if (!left || !right || !result) return
    app.show(right)
    app.view = 'compare'
    this.left = right
    this.right = left
    this.result = swapSides(result)
    this.select(at)
  }

  toggleFolded() {
    this.folded = !this.folded
    this.#opened = new Set()
    this.select(this.at)
  }
  /** Lists a folded run, given its first row. */
  unfold(row: number) {
    this.#opened = new Set(this.#opened).add(row)
    this.select(row)
  }

  /** Selects a row, and its event (or the one before the gap) in the other views. */
  select(row: number) {
    if (row < 0) return
    this.at = row
    app.selected = this.#leftNear(row)
    app.target = { row: app.selected }
  }
  /** Follows a selection made in another view. */
  follow(event: number) {
    if (!this.result || this.#leftNear(this.at) === event) return
    this.at = this.result.left.indexOf(rowOf(this.left!, 'tree', event))
  }
  #leftNear(row: number): number {
    const { left } = this.result!
    while (row >= 0 && left[row] < 0) row--
    return row < 0 ? -1 : left[row]
  }

  /** Goes to the next or previous difference, around the ends. */
  step(by: 1 | -1) {
    if (this.differences === 0) return
    const { blocks } = this.result!
    const b = this.#blocksUpTo(this.at)
    const next = by > 0 ? Math.ceil(b / 2) : Math.ceil(b / 2) - (b % 2) - 1
    this.select(blocks[((next + this.differences) % this.differences) * 2])
  }

  /** How many block edges lie at or before a row; odd inside a difference. */
  #blocksUpTo(row: number): number {
    const blocks = this.result?.blocks ?? []
    let lo = 0
    let hi = blocks.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (blocks[mid] <= row) lo = mid + 1
      else hi = mid
    }
    return lo
  }
}

export const compare = new Compare()
