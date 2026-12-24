import { aligner } from './align.ts'
import { EVENT_TYPES } from './event-types.ts'
import { sourceOf, visibleRows } from './filter.ts'
import type { Trace } from './trace.ts'

/** How the two sides of a compared row relate. */
export const Side = { same: 0, status: 1, left: 2, right: 3 } as const

/** Two traces as one list. Rows are tree rows, so a begin and its end are one. */
export interface Comparison {
  /** The event on each side, or -1 where that trace has none. */
  left: Int32Array<ArrayBuffer>
  right: Int32Array<ArrayBuffer>
  /** One of `Side` per row. */
  kind: Uint8Array<ArrayBuffer>
  /** Runs of differing rows: from (inclusive) and to (exclusive), alternating. */
  blocks: Int32Array<ArrayBuffer>
}

/** Pega puts timestamps, hashes and counters in names; they differ in every run. */
const VOLATILE = /_pa[\da-f]+pz|\bRH_\d+|[\da-f]{16,}|\d{5,}/gi
export const steady = (s: string) => s.replace(VOLATILE, '#')
/** Names of the same rule used on other data: D_Case[ID:A-1] and D_Case[ID:A-2]. */
const loose = (s: string) => s.replace(/\[.*$/s, '').replace(/\d+/g, '#')

/**
 * Same event: same type, event name, step method, name and step page, as in
 * Pega-TracerViewer. Rows left over between two matches get a second chance
 * without the parts that depend on the data.
 */
export function compareTraces(l: Trace, r: Trace): Comparison {
  const ids = new Map<string, number>()
  const a = keysOf(l, ids)
  const b = keysOf(r, ids)
  const match = new Int32Array(a.rows.length).fill(-1)
  aligner(a.exact, b.exact, ids.size, match)(0, a.rows.length, 0, b.rows.length)
  const again = aligner(a.loose, b.loose, ids.size, match)
  const sure = match.slice()
  for (let i = 0, from = 0, fromB = 0; i <= sure.length; i++) {
    if (i < sure.length && sure[i] < 0) continue
    const toB = i < sure.length ? sure[i] : b.rows.length
    again(from, i, fromB, toB)
    from = i + 1
    fromB = toB + 1
  }
  return merge(l, r, a.rows, b.rows, match)
}

function keysOf(t: Trace, ids: Map<string, number>) {
  const rows = visibleRows(t, 'tree', new Uint8Array(t.count).fill(1), null)
  const cached = (f: (s: string) => string) => {
    const seen: string[] = []
    return (id: number) => (seen[id] ??= f(t.strings[id]))
  }
  const firm = cached(steady)
  const free = cached(loose)
  const key = (s: string) => {
    let id = ids.get(s)
    if (id === undefined) ids.set(s, (id = ids.size))
    return id
  }
  const { type, eventName, stepMethod, name, stepPage } = t.text
  const exact = new Int32Array(rows.length)
  const relaxed = new Int32Array(rows.length)
  rows.forEach((i, at) => {
    const kind = `${t.strings[type[i]]}\n${t.strings[eventName[i]]}\n${t.strings[stepMethod[i]]}\n`
    exact[at] = key(`${kind}${firm(name[i])}\n${firm(stepPage[i])}`)
    // An interaction is named by its request, which is mostly data.
    relaxed[at] = key(`${kind}${EVENT_TYPES[t.typeIndex[i]].special === 'interaction' ? '' : free(name[i])}`)
  })
  return { rows, exact, loose: relaxed }
}

function merge(l: Trace, r: Trace, a: Int32Array, b: Int32Array, match: Int32Array): Comparison {
  const size = a.length + b.length - match.reduce((n, m) => n + (m >= 0 ? 1 : 0), 0)
  const left = new Int32Array(size).fill(-1)
  const right = new Int32Array(size).fill(-1)
  const kind = new Uint8Array(size)
  let n = 0
  let j = 0
  const rightUpTo = (to: number) => {
    for (; j < to; n++) {
      right[n] = b[j++]
      kind[n] = Side.right
    }
  }
  for (let i = 0; i < a.length; i++) {
    if (match[i] >= 0) {
      rightUpTo(match[i])
      right[n] = b[j++]
      kind[n] = outcome(l, a[i]) === outcome(r, right[n]) ? Side.same : Side.status
    } else kind[n] = Side.left
    left[n++] = a[i]
  }
  rightUpTo(b.length)

  const blocks: number[] = []
  for (let i = 0; i < size; i++) {
    const inside = kind[i] !== Side.same
    if (inside !== (blocks.length % 2 === 1)) blocks.push(i)
  }
  if (blocks.length % 2 === 1) blocks.push(size)
  return { left, right, kind, blocks: Int32Array.from(blocks) }
}

/** The status to compare. Some statuses are sizes, which don't count. */
function outcome(t: Trace, row: number): string {
  return t.strings[t.text.status[sourceOf(t, 'tree', row, true)]].toLowerCase().replace(/\d+/g, '#')
}

/** The same comparison seen from the other side. */
export function swapSides(c: Comparison): Comparison {
  const kind = c.kind.map((k) => (k === Side.left ? Side.right : k === Side.right ? Side.left : k))
  return { left: c.right, right: c.left, kind, blocks: c.blocks }
}

/**
 * The rows to list: all of them, or the differences with `context` rows
 * around each. A run left out appears as one entry, ~(its first row), and
 * lasts until the next entry. Runs in `opened` are listed after all.
 */
export function listRows(c: Comparison, folded: boolean, opened: ReadonlySet<number>, context = 3): Int32Array {
  const size = c.kind.length
  const out = new Int32Array(size)
  let n = 0
  let i = 0
  const show = (to: number) => {
    while (i < to) out[n++] = i++
  }
  if (!folded) show(size)
  for (let k = 0; i < size; k += 2) {
    const last = k >= c.blocks.length
    const from = i === 0 ? 0 : i + context
    const to = last ? size : c.blocks[k] - context
    // Leaving out a single row would save nothing.
    if (to - from > 1 && !opened.has(from)) {
      show(from)
      out[n++] = ~from
      i = to
    }
    show(last ? size : c.blocks[k + 1])
  }
  return out.subarray(0, n)
}
