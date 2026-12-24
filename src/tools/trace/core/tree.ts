import { NULL_ID } from '#shared/core/interner.ts'
import { BEGIN, END, EVENT_TYPES } from './event-types.ts'
import { Flag, type Trace, type Tree } from './trace.ts'

type Input = Pick<Trace, 'count' | 'kind' | 'typeIndex' | 'elapsed' | 'flags' | 'text'>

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
  const depth = new Uint16Array(n)
  const own = new Float64Array(n).fill(-1)
  const children = new Float64Array(n).fill(-1)
  const lastChild = new Int32Array(n).fill(-1)
  const childTime = new Float64Array(n)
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
      let s = stack.length - 1
      for (; s >= 0; s--) {
        const b = stack[s]
        if (
          interaction[b] === interaction[i] &&
          step[b] === step[i] &&
          t.typeIndex[b] === t.typeIndex[i] &&
          (!byName || name[b] === name[i])
        ) break // prettier-ignore
      }
      if (s >= 0) {
        const b = stack[s]
        // Anything opened after the match never got its end.
        for (let k = s + 1; k < stack.length; k++) t.flags[stack[k]] |= Flag.unmatched
        stack.length = s
        partner[b] = i
        partner[i] = b
        parent[i] = parent[b]
        depth[i] = depth[b]
        if (parent[b] >= 0 && t.elapsed[i] > 0) childTime[parent[b]] += t.elapsed[i]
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
      if (t.elapsed[i] > 0) childTime[p] += t.elapsed[i]
    }

    if (t.kind[i] === BEGIN) stack.push(i)
    else if (t.elapsed[i] >= 0) own[i] = t.elapsed[i]
  }

  for (const stack of stacks.values()) for (const b of stack) t.flags[b] |= Flag.unmatched
  return { parent, partner, firstChild, nextSibling, firstRoot, depth, own, children }
}
