import type { Trace } from './trace.ts'

/** One request of a trace. Its texts are ids into `Trace.strings`, 0 for those it does not have. */
export interface Request {
  dxId: number
  dxPath: number
  interaction: number
  requestor: number
  node: number
}
export interface Requests {
  /** For each event, the place of its request in `list`. */
  of: Uint32Array<ArrayBuffer>
  /** In the order in which they start. */
  list: Request[]
}

/**
 * Finds the request that each event belongs to. The pages of a Constellation
 * app call the DX API several times at once, so in the file these calls take
 * turns, often event by event. Each has an id of its own. What Pega does for a
 * call before that id is set is known by its requestor and interaction, as are
 * requests that are no DX API call.
 */
export function requestsOf(t: Pick<Trace, 'count' | 'strings' | 'text' | 'parent'>): Requests {
  const { dxId, dxPath, interaction, requestor, node } = t.text
  const has = (id: number) => t.strings[id] !== ''
  const wide = t.strings.length

  // The requestor and interaction of each event as one number, and the call that ran in them: 0 for none, -1 for several.
  const calls = new Map<number, number>()
  let last = 0
  const streamOf = (i: number) => {
    if (has(requestor[i])) last = requestor[i]
    return last * wide + (has(interaction[i]) ? interaction[i] : 0)
  }
  for (let i = 0; i < t.count; i++) {
    const stream = streamOf(i)
    const call = calls.get(stream) ?? 0
    if (!has(dxId[i])) calls.set(stream, call)
    else if (call !== dxId[i]) calls.set(stream, call === 0 ? dxId[i] : -1)
  }

  const of = new Uint32Array(t.count)
  const list: Request[] = []
  const byCall = new Map<number, number>()
  const byStream = new Map<number, number>()
  last = 0
  for (let i = 0; i < t.count; i++) {
    const stream = streamOf(i)
    // What an event contains stays with it, so that the tree can be split into requests.
    let at = t.parent[i] >= 0 ? of[t.parent[i]] : undefined
    if (at === undefined) {
      const call = has(dxId[i]) ? dxId[i] : Math.max(0, calls.get(stream)!)
      const [known, key] = call ? [byCall, call] : [byStream, stream]
      at = known.get(key)
      if (at === undefined) {
        at = list.push({ dxId: call, dxPath: 0, interaction: stream % wide, requestor: last, node: 0 }) - 1
        known.set(key, at)
      }
    }
    of[i] = at
    const request = list[at]
    if (!request.dxPath && has(dxPath[i])) request.dxPath = dxPath[i]
    if (!request.node && has(node[i])) request.node = node[i]
  }
  return { of, list }
}

/** The row that stands for a request, not an event: a number below -1, as -1 means no row. */
export const headOf = (request: number) => -2 - request
/** The request that a row stands for, or -1 for an event. */
export const headed = (row: number) => (row < -1 ? -2 - row : -1)

/** Puts rows together by request, each under a row for the request itself. Of requests that are not open only that row is left. */
export function groupRows({ of, list }: Requests, rows: Int32Array, open: Uint8Array): Int32Array {
  const sizes = new Uint32Array(list.length)
  for (const row of rows) sizes[of[row]]++
  const next = new Uint32Array(list.length)
  let n = 0
  sizes.forEach((size, r) => {
    next[r] = n
    if (size > 0) n += 1 + (open[r] ? size : 0)
  })
  const out = new Int32Array(n)
  sizes.forEach((size, r) => size > 0 && (out[next[r]++] = headOf(r)))
  for (const row of rows) if (open[of[row]]) out[next[of[row]]++] = row
  return out
}

/** For each request, how many of the marked events it has, and their flags. */
export function requestTotals(t: Pick<Trace, 'count' | 'flags'>, { of, list }: Requests, marks: Uint8Array): { events: number; flags: number }[] {
  const out = list.map(() => ({ events: 0, flags: 0 }))
  for (let i = 0; i < t.count; i++) {
    if (!marks[i]) continue
    const total = out[of[i]]
    total.events++
    total.flags |= t.flags[i]
  }
  return out
}
