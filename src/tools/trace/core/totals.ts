import { steady } from './compare.ts'
import { EVENT_TYPES } from './event-types.ts'
import { FROM_END, isRow, sourceOf } from './filter.ts'
import { spanOf } from './timeline.ts'
import type { TextColumn, Trace } from './trace.ts'

/** Tree rows that share a value, with the time spent in them. Seconds. */
export interface Total {
  /** String id of the shared value; 1 (empty) when blank. */
  id: number
  count: number
  /** Own time added up, so nothing is counted twice. */
  own: number
  /** Longest own time, and the row that had it. */
  max: number
  slowest: number
}

const own = (t: Trace, row: number) => t.own[sourceOf(t, 'tree', row, true)]

/** Groups rows by a column, most own time first. `scope` marks the events to count. */
export function totalsBy(t: Trace, col: TextColumn, scope: Uint8Array | null = null): Total[] {
  const groups = new Map<number, Total>()
  for (let i = 0; i < t.count; i++) {
    if ((scope && !scope[i]) || !isRow(t, 'tree', i)) continue
    const cell = t.text[col][sourceOf(t, 'tree', i, FROM_END.has(col))]
    const id = t.strings[cell] ? cell : 1
    let g = groups.get(id)
    if (!g) groups.set(id, (g = { id, count: 0, own: 0, max: 0, slowest: i }))
    const v = own(t, i)
    g.count++
    if (v > 0) g.own += v
    if (v > g.max) [g.max, g.slowest] = [v, i]
  }
  return [...groups.values()].sort((a, b) => b.own - a.own || b.count - a.count)
}

export interface Repeat {
  /** The event that directly contains them, or -1 at the top level. */
  parent: number
  first: number
  count: number
  /** Seconds. */
  total: number
}
export const MANY = 5
const QUERY = EVENT_TYPES.findIndex((e) => e.name === 'DB Query')

/**
 * The same query run at least MANY times directly inside one event: a loop that
 * one query could replace. Queries without a name can't be told apart, so they
 * are left out.
 */
export function repeatedQueries(t: Trace, scope: Uint8Array | null = null): Repeat[] {
  const groups = new Map<string, Repeat>()
  const names = new Map<number, string>()
  const { name, stepMethod, stepPage } = t.text
  for (let i = 0; i < t.count; i++) {
    if (t.typeIndex[i] !== QUERY || (scope && !scope[i]) || !t.strings[name[i]]) continue
    let text = names.get(name[i])
    if (text === undefined) names.set(name[i], (text = steady(t.strings[name[i]])))
    const key = `${t.parent[i]} ${stepMethod[i]} ${stepPage[i]} ${text}`
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { parent: t.parent[i], first: i, count: 0, total: 0 }))
    g.count++
    g.total += Math.max(0, t.elapsed[i])
  }
  return [...groups.values()].filter((g) => g.count >= MANY).sort((a, b) => b.count - a.count || b.total - a.total)
}

/** Total seconds of a row; by its timestamps when Pega gave no elapsed time. */
function weight(t: Trace, row: number): number {
  const v = t.elapsed[sourceOf(t, 'tree', row, true)]
  if (v >= 0) return v
  const s = spanOf(t, row)
  return s ? (s[1] - s[0]) / 1000 : 0
}

/** Follows the slowest child down, until a row spends more time itself than in any child. */
export function hotPath(t: Trace, row: number): number {
  for (;;) {
    let next = -1
    let most = 0
    for (let k = t.firstChild[row]; k >= 0; k = t.nextSibling[k]) {
      const w = weight(t, k)
      if (w > most) [next, most] = [k, w]
    }
    if (next < 0 || own(t, row) > most) return row
    row = next
  }
}
