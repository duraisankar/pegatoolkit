import { isRow, PROBLEM, rowFlags } from './filter.ts'
import { type Range, spanOf } from './timeline.ts'
import type { Trace } from './trace.ts'

/** Per tree row: the time it and everything inside it covers, and how many levels that is. */
export interface Cover {
  /** Epoch ms; `from` is above `to` when no time is known. */
  from: Float64Array<ArrayBuffer>
  to: Float64Array<ArrayBuffer>
  levels: Uint16Array<ArrayBuffer>
}

/**
 * A row's own timestamps don't always hold its contents: a begin may lack its
 * end, and stamps are rounded. A flame graph needs parents that do.
 */
export function coverOf(t: Trace): Cover {
  const from = new Float64Array(t.count).fill(Infinity)
  const to = new Float64Array(t.count).fill(-Infinity)
  const levels = new Uint16Array(t.count).fill(1)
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
    levels[p] = Math.max(levels[p], levels[i] + 1)
  }
  return { from, to, levels }
}

/** Marks the tree rows that ran, or contain something that ran, in a range of time. Their ancestors always pass too. */
export function during(t: Trace, cover: Cover, [lo, hi]: Range): Uint8Array {
  const marks = new Uint8Array(t.count)
  for (let i = 0; i < t.count; i++) if (isRow(t, 'tree', i) && cover.from[i] <= hi && cover.to[i] >= lo) marks[i] = 1
  return marks
}

/** Where each top row goes. Levels count down from the top of the graph. */
export interface Plan {
  roots: { row: number; level: number }[]
  /** A heading per requestor, when there are several. `id` is a string id. */
  headings: { id: number; level: number }[]
  levels: number
}

/** Stamps are rounded, so rows that follow each other may seem to overlap a little. */
const SLACK = 5

/** Requestors run at the same time, so each gets its own lane, or more if its rows overlap. */
export function planOf(t: Trace, cover: Cover, root: number): Plan {
  if (root >= 0) return { roots: [{ row: root, level: 0 }], headings: [], levels: cover.levels[root] }
  interface Lane {
    end: number
    levels: number
    rows: number[]
  }
  const byRequestor = new Map<number, Lane[]>()
  let requestor = 0
  for (let i = t.firstRoot; i >= 0; i = t.nextSibling[i]) {
    if (t.strings[t.text.requestor[i]]) requestor = t.text.requestor[i]
    if (cover.from[i] > cover.to[i]) continue
    let lanes = byRequestor.get(requestor)
    if (!lanes) byRequestor.set(requestor, (lanes = []))
    let lane = lanes.find((l) => cover.from[i] >= l.end - SLACK)
    if (!lane) lanes.push((lane = { end: 0, levels: 0, rows: [] }))
    lane.rows.push(i)
    lane.end = Math.max(lane.end, cover.to[i])
    lane.levels = Math.max(lane.levels, cover.levels[i])
  }
  const plan: Plan = { roots: [], headings: [], levels: 0 }
  for (const [id, lanes] of byRequestor) {
    if (byRequestor.size > 1) plan.headings.push({ id, level: plan.levels++ })
    for (const lane of lanes) {
      for (const row of lane.rows) plan.roots.push({ row, level: plan.levels })
      plan.levels += lane.levels
    }
  }
  return plan
}

export interface Box {
  row: number
  /** Pixels; may reach outside the graph. */
  x: number
  width: number
  level: number
  /** Too narrow to look into: stands for its contents and its close neighbours. */
  small: boolean
  /** Problem flags; a small box includes those inside it. */
  flags: number
  /** Left out by the filters, with everything it stands for. */
  dim: boolean
}
/** Marks of the rows that pass the filters, and of those with their ancestors. */
export interface Lit {
  match: Uint8Array
  keep: Uint8Array
}
const SMALL = 2

/** The boxes to draw for a time range. Problems and matches are never dropped for lack of room. */
export function boxesOf(t: Trace, cover: Cover, plan: Plan, within: Uint8Array, [lo, hi]: Range, width: number, lit: Lit | null = null): Box[] {
  const out: Box[] = []
  const scale = width / (hi - lo)
  /** Per level: the pixel the last small box is in, and the problems shown there. */
  const pixel = new Int32Array(plan.levels).fill(-1)
  const shown = new Uint8Array(plan.levels)
  const bright = new Uint8Array(plan.levels)
  for (const root of plan.roots) {
    const base = root.level - t.depth[root.row]
    let i = root.row
    while (true) {
      const [a, b] = [cover.from[i], cover.to[i]]
      let deeper = false
      if (a <= b && b >= lo && a <= hi) {
        const x = (a - lo) * scale
        const w = (b - a) * scale
        const level = base + t.depth[i]
        const small = w < SMALL
        const flags = (rowFlags(t, 'tree', i) | (small ? within[i] : 0)) & PROBLEM
        const dim = lit !== null && !(small ? lit.keep : lit.match)[i]
        const at = Math.floor(x)
        const again = small && pixel[level] === at
        // In a pixel that is taken, only something new is worth drawing over it.
        if (!again || (dim ? !bright[level] && flags & ~shown[level] : !bright[level] || flags & ~shown[level])) {
          out.push({ row: i, x, width: w, level, small, flags, dim })
          if (small) {
            shown[level] = again && bright[level] === (dim ? 0 : 1) ? shown[level] | flags : flags
            bright[level] = dim ? 0 : 1
            pixel[level] = at
          }
        }
        deeper = !small && t.firstChild[i] >= 0
      }
      if (deeper) {
        i = t.firstChild[i]
        continue
      }
      while (i !== root.row && t.nextSibling[i] < 0) i = t.parent[i]
      if (i === root.row) break
      i = t.nextSibling[i]
    }
  }
  return out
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
