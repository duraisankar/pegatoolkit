import { EMPTY_ID, NULL_ID } from '#shared/core/interner.ts'
import { END } from './event-types.ts'
import { Flag, type TextColumn, type Trace } from './trace.ts'

export type Mode = 'tree' | 'table'

/** A tree row stands for a begin/end pair; its outcome is on the end event. */
export const FROM_END: ReadonlySet<TextColumn> = new Set(['status'])

/** The event that supplies a column's value for a row. */
export function sourceOf(t: Trace, mode: Mode, row: number, fromEnd: boolean): number {
  return fromEnd && mode === 'tree' && t.partner[row] > row ? t.partner[row] : row
}

/** In the tree, a matched end is shown on its begin's row. */
export const isRow = (t: Trace, mode: Mode, i: number) => mode === 'table' || t.kind[i] !== END || t.partner[i] < 0

export function rowOf(t: Trace, mode: Mode, i: number): number {
  return isRow(t, mode, i) ? i : t.partner[i]
}

/** Flags of a row, including its end event's in the tree. */
export function rowFlags(t: Trace, mode: Mode, row: number): number {
  const p = t.partner[row]
  return mode === 'tree' && p > row ? t.flags[row] | t.flags[p] : t.flags[row]
}

export const PROBLEM = Flag.warn | Flag.fail | Flag.exception

/** For each event, the problem flags of everything nested inside it. */
export function problemsInside(t: Trace): Uint8Array {
  const inside = new Uint8Array(t.count)
  for (let i = t.count - 1; i >= 0; i--) {
    const p = t.parent[i]
    if (p >= 0) inside[p] |= inside[i] | (t.flags[i] & PROBLEM)
  }
  return inside
}

/** Marks the events nested inside `root`, not `root` itself. */
export function inside(t: Trace, root: number): Uint8Array {
  const marks = new Uint8Array(t.count)
  marks[root] = 1
  for (let i = root + 1; i < t.count; i++) if (t.parent[i] >= 0) marks[i] = marks[t.parent[i]]
  marks[root] = 0
  return marks
}

/** Marks a tree row and all it contains, end events included. */
export function scopeOf(t: Trace, root: number): Uint8Array {
  const marks = inside(t, root)
  marks[root] = 1
  if (t.partner[root] > root) marks[t.partner[root]] = 1
  return marks
}

/** Absent and empty look the same to the reader, so filter them together. */
const norm = (id: number) => (id === NULL_ID ? EMPTY_ID : id)

/**
 * Calls back with each value that a row has in a column, as a query sees them:
 * a tree row has those of its begin and of its end. Letter case makes no
 * difference to a query, so of values that differ only in that it gives one.
 */
export function eachCell(t: Trace, mode: Mode, col: TextColumn, passes: (row: number) => boolean, oncell: (id: number, row: number) => void) {
  const cells = t.text[col]
  const fromEnd = FROM_END.has(col)
  const first = new Map<string, number>()
  const known = new Uint32Array(t.strings.length) // most values are on many events
  const idOf = (cell: number) => {
    const id = norm(cell)
    if (known[id] > 0) return known[id]
    const text = t.strings[id].toLowerCase()
    if (!first.has(text)) first.set(text, id)
    return (known[id] = first.get(text)!)
  }
  for (let i = 0; i < t.count; i++) {
    if (!isRow(t, mode, i) || !passes(i)) continue
    const id = idOf(cells[sourceOf(t, mode, i, fromEnd)])
    oncell(id, i)
    const end = sourceOf(t, mode, i, true)
    if (fromEnd || end === i) continue
    const other = idOf(cells[end])
    if (other !== id) oncell(other, i)
  }
}

/** Marks every ancestor of a matching row, so the tree keeps its context. */
export function withAncestors(t: Trace, match: Uint8Array): Uint8Array {
  const keep = match.slice()
  // Parents always come before their children, so one backward pass is enough.
  for (let i = t.count - 1; i >= 0; i--) if (keep[i] && t.parent[i] >= 0) keep[t.parent[i]] = 1
  return keep
}

/** Row list for the grid, top to bottom. A `root` limits the tree to that row and its contents. */
export function visibleRows(t: Trace, mode: Mode, expanded: Uint8Array, keep: Uint8Array | null, root = -1): Int32Array {
  const out = new Int32Array(t.count)
  let n = 0
  if (mode === 'table') {
    for (let i = 0; i < t.count; i++) if (!keep || keep[i]) out[n++] = i
    return out.subarray(0, n)
  }
  let i = root >= 0 ? root : t.firstRoot
  while (i >= 0) {
    const shown = !keep || keep[i] === 1
    if (shown) out[n++] = i
    if (shown && expanded[i] && t.firstChild[i] >= 0) {
      i = t.firstChild[i]
      continue
    }
    while (i >= 0 && i !== root && t.nextSibling[i] < 0) i = t.parent[i]
    if (i < 0 || i === root) break
    i = t.nextSibling[i]
  }
  return out.subarray(0, n)
}

/**
 * Distinct values of a column with the number of rows that a filter for each lists, most common first.
 * Counts only rows marked in every one of `within`; a null there leaves nothing out.
 * Values in `always` are listed even when no row is left for them.
 */
export function valueCounts(t: Trace, mode: Mode, col: TextColumn, within: (Uint8Array | null)[] = [], always: Iterable<number> = []): { id: number; count: number }[] {
  const masks = within.filter((m) => m !== null)
  const counts = new Map<number, number>()
  eachCell(t, mode, col, (row) => masks.every((m) => m[row]), (id) => counts.set(id, (counts.get(id) ?? 0) + 1)) // prettier-ignore
  const listed = new Set([...counts.keys()].map((id) => t.strings[id].toLowerCase()))
  for (const id of always) if (!listed.has(t.strings[id].toLowerCase())) counts.set(norm(id), 0)
  return [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id - b.id)
}
