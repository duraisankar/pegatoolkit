import { EMPTY_ID, NULL_ID } from '#shared/core/interner.ts'
import { BEGIN, END, EVENT_TYPES } from './event-types.ts'
import { Flag, type Trace, type Tree } from './trace.ts'

/** Absent and empty are the same. */
const blank = (id: number) => id === NULL_ID || id === EMPTY_ID

type Input = Pick<Trace, 'count' | 'kind' | 'typeIndex' | 'elapsed' | 'flags' | 'text' | 'strings'>

/**
 * Pairs begin and end events and nests everything between them. A trace can
 * interleave several requestors (background loads, DX API calls). Each one runs
 * serially, so each gets its own stack; one shared stack would mis-pair them.
 * Matched end events are not children: they belong to their begin's row.
 */
export function buildTree(t: Input): Tree {
  const n = t.count
  const { interaction, step, name, dxId, requestor } = t.text
  const parent = new Int32Array(n).fill(-1)
  const partner = new Int32Array(n).fill(-1)
  const firstChild = new Int32Array(n).fill(-1)
  const nextSibling = new Int32Array(n).fill(-1)
  const depth = new Uint32Array(n)
  const own = new Float64Array(n).fill(NaN)
  const children = new Float64Array(n).fill(NaN)
  const lastChild = new Int32Array(n).fill(-1)
  const childTime = new Float64Array(n)
  /** Adds the time of a closed row to what holds it. When its end gives none, that is the time of its begin, but no less than that of what it contains. */
  const close = (row: number, elapsed: number) => {
    if (parent[row] >= 0) childTime[parent[row]] += elapsed >= 0 ? elapsed : Math.max(t.elapsed[row], childTime[row])
  }
  // Real traces mix case, and a search makes no difference between names that differ only in that.
  const sameName = (a: number, b: number) => name[a] === name[b] || t.strings[name[a]].toLowerCase() === t.strings[name[b]].toLowerCase()
  let firstRoot = -1
  let lastRoot = -1
  let lastRequestor = NULL_ID
  const stacks = new Map<number, number[]>()

  for (let i = 0; i < n; i++) {
    if (requestor[i] !== NULL_ID) lastRequestor = requestor[i]
    const stream = dxId[i] * 2 ** 32 + lastRequestor
    let stack = stacks.get(stream)
    if (!stack) stacks.set(stream, (stack = []))

    if (t.kind[i] === END) {
      const byName = EVENT_TYPES[t.typeIndex[i]].pairByName
      let s = -1
      for (let k = stack.length - 1; k >= 0; k--) {
        const b = stack[k]
        if (interaction[b] !== interaction[i] || step[b] !== step[i] || t.typeIndex[b] !== t.typeIndex[i]) continue
        const same = !byName || sameName(b, i)
        // One without a name may belong to any, but a begin with the right one goes first.
        if (same || (s < 0 && (blank(name[b]) || blank(name[i])))) s = k
        if (same) break
      }
      if (s >= 0) {
        const b = stack[s]
        // Anything opened after the match never got its end.
        for (let k = stack.length - 1; k > s; k--) {
          t.flags[stack[k]] |= Flag.unmatched
          close(stack[k], -1)
        }
        stack.length = s
        partner[b] = i
        partner[i] = b
        parent[i] = parent[b]
        depth[i] = depth[b]
        close(b, t.elapsed[i])
        if (t.elapsed[i] >= 0) {
          own[i] = t.elapsed[i] - childTime[b]
          if (firstChild[b] >= 0) children[i] = childTime[b]
        }
        continue
      }
      t.flags[i] |= Flag.unmatched
    }

    // Innermost open event of the same interaction, else simply the innermost.
    let p = -1
    for (let s = stack.length - 1; s >= 0 && p < 0; s--) {
      if (interaction[stack[s]] === interaction[i]) p = stack[s]
    }
    if (p < 0 && stack.length > 0) p = stack[stack.length - 1]

    parent[i] = p
    if (p < 0) {
      if (lastRoot < 0) firstRoot = i
      else nextSibling[lastRoot] = i
      lastRoot = i
    } else {
      depth[i] = depth[p] + 1
      if (lastChild[p] < 0) firstChild[p] = i
      else nextSibling[lastChild[p]] = i
      lastChild[p] = i
      // The time of a begin is added by `close`.
      if (t.kind[i] !== BEGIN && t.elapsed[i] > 0) childTime[p] += t.elapsed[i]
    }

    if (t.kind[i] === BEGIN) stack.push(i)
    else if (t.elapsed[i] >= 0) own[i] = t.elapsed[i]
  }

  for (const stack of stacks.values()) for (const b of stack) t.flags[b] |= Flag.unmatched
  return { parent, partner, firstChild, nextSibling, firstRoot, depth, own, children }
}
