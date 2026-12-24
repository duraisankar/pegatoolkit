import { isRow, PROBLEM, rowFlags } from './filter.ts'
import { type Range, spanOf } from './timeline.ts'
import type { Trace } from './trace.ts'

/** Per tree row: the time it and everything inside it covers. */
export interface Cover {
  /** Epoch ms; `from` is above `to` when no time is known. */
  from: Float64Array<ArrayBuffer>
  to: Float64Array<ArrayBuffer>
}

/**
 * A row's own timestamps don't always hold its contents: a begin may lack its
 * end, and stamps are rounded. The time bar needs parents that do.
 */
export function coverOf(t: Trace): Cover {
  const from = new Float64Array(t.count).fill(Infinity)
  const to = new Float64Array(t.count).fill(-Infinity)
  // Parents always come before their children, so one backward pass is enough.
  for (let i = t.count - 1; i >= 0; i--) {
    if (!isRow(t, 'tree', i)) continue
    const s = spanOf(t, i)
    if (s) {
      from[i] = Math.min(from[i], s[0])
      to[i] = Math.max(to[i], s[1])
    }
    const p = t.parent[i]
    if (p < 0) continue
    from[p] = Math.min(from[p], from[i])
    to[p] = Math.max(to[p], to[i])
  }
  return { from, to }
}

/** Marks the tree rows that ran, or contain something that ran, in a range of time. Their ancestors always pass too. */
export function during(t: Trace, cover: Cover, [lo, hi]: Range): Uint8Array {
  const marks = new Uint8Array(t.count)
  for (let i = 0; i < t.count; i++) if (isRow(t, 'tree', i) && cover.from[i] <= hi && cover.to[i] >= lo) marks[i] = 1
  return marks
}

/** The whole trace as a skyline: nesting depth and problem flags per slice of time. */
export function skyline(t: Trace, cover: Cover, scope: Uint8Array | null, root: number, [lo, hi]: Range, slices: number) {
  const depth = new Uint16Array(slices)
  const flags = new Uint8Array(slices)
  const base = root >= 0 ? t.depth[root] : 0
  const slice = (ms: number) => Math.max(0, Math.min(slices - 1, Math.floor(((ms - lo) / (hi - lo)) * slices)))
  for (let i = 0; i < t.count; i++) {
    if ((scope && !scope[i]) || !isRow(t, 'tree', i) || cover.from[i] > cover.to[i]) continue
    const to = slice(cover.to[i])
    const level = t.depth[i] - base + 1
    for (let k = slice(cover.from[i]); k <= to; k++) if (depth[k] < level) depth[k] = level
    // The outcome is known when the event ends.
    flags[to] |= rowFlags(t, 'tree', i) & PROBLEM
  }
  return { depth, flags }
}
