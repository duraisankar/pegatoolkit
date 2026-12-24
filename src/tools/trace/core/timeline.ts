import { SINGLE } from './event-types.ts'
import type { Trace } from './trace.ts'

export type Range = readonly [from: number, to: number]
type Timed = Pick<Trace, 'count' | 'kind' | 'partner' | 'time' | 'elapsed'>

/**
 * When a tree row ran, in epoch ms, or null when unknown. Pega stamps a single
 * event as it finishes, so its bar reaches back by its elapsed time.
 */
export function spanOf(t: Timed, row: number): Range | null {
  const at = t.time[row]
  if (Number.isNaN(at)) return null
  const end = t.partner[row]
  if (end > row) return [at, Math.max(at, t.time[end] || at)]
  if (t.kind[row] === SINGLE && t.elapsed[row] > 0) return [at - t.elapsed[row] * 1000, at]
  return [at, at]
}

/** The time covered by all events, or only by the marked ones. */
export function extentOf(t: Timed, marks: Uint8Array | null = null): Range {
  let from = Infinity
  let to = -Infinity
  for (let i = 0; i < t.count; i++) {
    const s = marks && !marks[i] ? null : spanOf(t, i)
    if (!s) continue
    if (s[0] < from) from = s[0]
    if (s[1] > to) to = s[1]
  }
  return from <= to ? [from, Math.max(to, from + 1)] : [0, 1]
}

export const MIN_SPAN = 5 // ms; timestamps have 1 ms precision

/** Moves a wanted range inside the extent, keeping its length when it fits. */
export function clampRange([from, to]: Range, [lo, hi]: Range): Range {
  const length = Math.min(Math.max(to - from, MIN_SPAN), Math.max(hi - lo, MIN_SPAN))
  const start = Math.max(lo, Math.min(from, hi - length))
  return [start, start + length]
}

/** Round tick positions in ms from `origin`, about `target` of them. */
export function ticks([from, to]: Range, origin: number, target: number): { step: number; at: number[] } {
  const rough = (to - from) / Math.max(1, target)
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((m) => m * unit).find((s) => s >= rough)!
  const at: number[] = []
  for (let k = Math.ceil((from - origin) / step); k * step <= to - origin; k++) at.push(k * step)
  return { step, at }
}
