/**
 * Files that hold some of the same entries, as when a log was saved twice while
 * it grew, or was rolled over in between. Each entry is kept once, or every
 * count would be wrong.
 *
 * Leaving out an entry that was really logged twice would be just as wrong. So
 * entries are the same only when all that is known of them is, and files share
 * entries only when one is all in the other, or both have a stretch without a
 * gap that ends where a file does. Two nodes log the same in the same
 * millisecond more often than one would think, as jobs run by the clock, but
 * not everything. The entries need several times too: a log that goes on in the
 * next file never goes back in time, but may well repeat a line in a millisecond.
 */
import { logOf } from './meaning.ts'
import { isSame, type Rows, type Whole } from './log.ts'
import { TEXTS, VALUES } from './writer.ts'

/** Two files with some of the same entries, which only the first one keeps. */
export interface Shared {
  kept: string
  other: string
  entries: number
  /** They may really have been logged twice. Both files keep them. */
  unsure?: boolean
}
/** Reads a stretch of a file again, by its place in the list. */
type Read = (file: number, from: number, to: number) => Promise<Uint8Array>

/** Different times that files have to share, and those of different nodes. Two nodes may log the same as they start. */
const TIMES = 2
const TIMES_OF_NODES = 10
/** Entries of one time that are compared one by one. For more, looking them up is faster. */
const FEW = 16

/** A cut inside an exception leaves its first part and that of the line with its hash. */
const MOST_CUT = 3
/** Each try reads the file again. */
const MOST_TRIES = 20

const COMPARED = [...TEXTS, ...VALUES]
const isSameEntry = (a: Rows, i: number, b: Rows, j: number) => COMPARED.every((k) => a.ids[k].get(i) === b.ids[k].get(j))
const keyOf = (rows: Rows, i: number) => COMPARED.map((k) => rows.ids[k].get(i)).join(' ')

/** The entries of a file that have a time, by time. Those of one time stay as they are. */
function byTime({ time, count }: Rows): Uint32Array {
  const order = Uint32Array.from({ length: count }, (_, i) => i).filter((i) => !Number.isNaN(time[i]))
  // Almost always in order already.
  for (let k = 1; k < order.length; k++) if (time[order[k]] < time[order[k - 1]]) return order.sort((i, j) => time[i] - time[j] || i - j)
  return order
}

interface Match {
  /** Entries that are the same, by their place in each file. */
  a: number[]
  b: number[]
  /** How many different times they have. */
  times: number
}
/** The entries of two files that a cut at an edge left only a part of. */
interface Cut {
  a: number[]
  b: number[]
}
/** Pairs the entries that two files both have. One that both have twice makes two pairs. */
function match(a: Rows, inA: Uint32Array, b: Rows, inB: Uint32Array): Match {
  const out: Match = { a: [], b: [], times: 0 }
  const endOf = (rows: Rows, order: Uint32Array, from: number) => {
    let to = from + 1
    while (to < order.length && rows.time[order[to]] === rows.time[order[from]]) to++
    return to
  }
  for (let p = 0, q = 0; p < inA.length && q < inB.length; ) {
    const ahead = a.time[inA[p]] - b.time[inB[q]]
    if (ahead < 0) p++
    else if (ahead > 0) q++
    else {
      const [pEnd, qEnd] = [endOf(a, inA, p), endOf(b, inB, q)]
      const before = out.a.length
      if (pEnd - p <= FEW) {
        const used = new Set<number>()
        for (let j = q; j < qEnd && used.size < pEnd - p; j++) {
          for (let i = p; i < pEnd; i++) {
            if (used.has(i) || !isSameEntry(a, inA[i], b, inB[j])) continue
            used.add(i)
            out.a.push(inA[i])
            out.b.push(inB[j])
            break
          }
        }
      } else {
        const waiting = new Map<string, number[]>()
        for (let i = pEnd - 1; i >= p; i--) {
          const key = keyOf(a, inA[i])
          const list = waiting.get(key)
          if (list) list.push(inA[i])
          else waiting.set(key, [inA[i]])
        }
        for (let j = q; j < qEnd; j++) {
          const i = waiting.get(keyOf(b, inB[j]))?.pop()
          if (i === undefined) continue
          out.a.push(i)
          out.b.push(inB[j])
        }
      }
      if (out.a.length > before) out.times++
      ;[p, q] = [pEnd, qEnd]
    }
  }
  return out
}

/** Whether the names of two files say that they are from different nodes. A file with a name of its own may be from any. */
const isApart = (a: Whole, b: Whole) => a.node !== b.node && logOf(a.name) !== '' && logOf(b.name) !== ''
const timesNeeded = (a: Whole, b: Whole) => (isApart(a, b) ? TIMES_OF_NODES : TIMES)

/** Whether two files with the same entries are one that was opened twice, and not two nodes that logged the same. */
export function isTwin(a: Whole, b: Whole): boolean {
  return isSame(a, b) && (!isApart(a, b) || new Set(a.rows.time.subarray(0, a.rows.count)).size >= TIMES_OF_NODES)
}

/**
 * The longest stretch that two files both have without a gap, from where one
 * of them starts to where one ends, but for what was cut off there. Null when
 * there is none.
 */
function stretch(a: Rows, b: Rows, cut: Cut): Match | null {
  const inside = ({ count }: Rows, edges: number[]) => {
    const off = new Set(edges)
    let [from, to] = [0, count]
    while (off.has(from)) from++
    while (to > from && off.has(to - 1)) to--
    return [from, to]
  }
  const [[a0, a1], [b0, b1]] = [inside(a, cut.a), inside(b, cut.b)]
  let best = { i: 0, j: 0, length: 0 }
  const isAt = (i: number, j: number) => a.time[i] === b.time[j] && isSameEntry(a, i, b, j)
  function tryAt(i: number, j: number) {
    const length = Math.min(a1 - i, b1 - j)
    if (length <= best.length) return
    for (let k = 0; k < length; k++) if (!isAt(i + k, j + k)) return
    best = { i, j, length }
  }
  if (b0 < b1) for (let i = a0; i < a1; i++) tryAt(i, b0)
  if (a0 < a1) for (let j = b0; j < b1; j++) tryAt(a0, j)
  if (best.length === 0) return null
  const places = (from: number) => Array.from({ length: best.length }, (_, k) => from + k)
  return { a: places(best.i), b: places(best.j), times: new Set(a.time.subarray(best.i, best.i + best.length)).size }
}

const isEqual = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i])

/** Leaves the entries that an earlier file has too out of the later ones. Tells which files shared some. */
export async function leaveOutShared(files: Whole[], read: Read): Promise<Shared[]> {
  const orders = files.map((f) => byTime(f.rows))
  const kinds = files.map((f) => logOf(f.name))
  const gone = files.map((f) => new Uint8Array(f.rows.count))
  const out: Shared[] = []
  const unsure: { a: number; b: number; same: Match; cut: Cut }[] = []

  /**
   * The entries at an edge of file x that are only what a cut left of entries
   * that file y has whole. `found` has the places in x of those that both have.
   * What is beyond these is a cut when y has the same bytes in the same place.
   */
  async function cutOff(x: number, y: number, found: Set<number>, atEnd: boolean): Promise<number[]> {
    const [own, other] = [files[x].rows, files[y].rows]
    const edge: number[] = []
    const step = atEnd ? -1 : 1
    let next = atEnd ? own.count - 1 : 0
    for (; !found.has(next); next += step) if (edge.push(next) > MOST_CUT) return []
    if (edge.length === 0) return []
    const [first, last] = [Math.min(...edge), Math.max(...edge)]
    const [start, end] = [own.ids.start.get(first), own.ids.end.get(last)]
    const cut = await read(x, start, end)
    let tries = 0
    for (const j of orders[y]) {
      // Several may be the same as the one beside the edge.
      if (other.time[j] !== own.time[next] || !isSameEntry(own, next, other, j)) continue
      const from = atEnd ? other.ids.end.get(j) : other.ids.start.get(j) - cut.length
      if (from >= 0 && from + cut.length <= files[y].size && isEqual(cut, await read(y, from, from + cut.length))) return edge
      if (++tries === MOST_TRIES) break
    }
    return []
  }

  for (let b = 1; b < files.length; b++) {
    for (let a = 0; a < b; a++) {
      if (kinds[a] && kinds[b] && kinds[a] !== kinds[b]) continue
      const same = match(files[a].rows, orders[a], files[b].rows, orders[b])
      const apart = isApart(files[a], files[b])
      if (same.times === 0 || (same.times === 1 && apart)) continue
      const cut: Cut = { a: [], b: [] }
      for (const [side, x, y] of [['a', a, b], ['b', b, a]] as const) {
        const found = new Set(same[side])
        for (const atEnd of [false, true]) cut[side].push(...(await cutOff(x, y, found, atEnd)))
      }
      const isWhole = (side: 'a' | 'b', file: number) => same[side].length + cut[side].length === files[file].rows.count
      const both = isWhole('a', a) || isWhole('b', b) ? same : stretch(files[a].rows, files[b].rows, cut)
      if (!both || both.times < timesNeeded(files[a], files[b])) {
        // That different nodes log the same here and there is no reason for doubt.
        if (both || !apart) unsure.push({ a, b, same: both ?? same, cut: both ? cut : { a: [], b: [] } })
        continue
      }
      let entries = 0
      const drop = (file: number, i: number) => {
        if (gone[file][i]) return
        gone[file][i] = 1
        entries++
      }
      for (const i of cut.a) drop(a, i)
      for (const j of [...both.b, ...cut.b]) drop(b, j)
      if (entries > 0) out.push({ kept: files[a].name, other: files[b].name, entries })
    }
  }
  // Only now is it known which of them a third file has left out.
  for (const { a, b, same, cut } of unsure) {
    const pairs = same.a.filter((i, k) => !gone[a][i] && !gone[b][same.b[k]]).length
    if (pairs === 0) continue
    const cuts = cut.a.filter((i) => !gone[a][i]).length + cut.b.filter((j) => !gone[b][j]).length
    out.push({ kept: files[a].name, other: files[b].name, entries: pairs + cuts, unsure: true })
  }
  files.forEach(({ rows }, n) => gone[n].includes(1) && rows.keep((i) => gone[n][i] === 0))
  return out
}
