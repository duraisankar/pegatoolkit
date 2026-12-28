/**
 * Finds the events that a query asks for. What the index knows is worked out
 * at once. The file is then read only for the events that this leaves open, so
 * `type=Alert primary.pyStatusWork=Open` reads the alerts and nothing else.
 *
 * Every part of a query keeps what is known of each event: NO, OPEN or YES. In
 * that order AND is the lowest, OR the highest, and NOT turns them around.
 */
import { readStore } from '#shared/core/packed.ts'
import { release } from '#shared/core/release.ts'
import { clauses, fieldOf, isExact, unquote } from '#shared/core/query.ts'
import { type FieldId, knownField } from './fields.ts'
import { FROM_END, isRow, type Mode } from './filter.ts'
import { eachValue, type Reference, refersTo } from './properties.ts'
import { type FieldPart, type Node, numberTest, parseQuery, referenceOf, textTest } from './query.ts'
import { Flag, type TextColumn, type Trace } from './trace.ts'
import { hasOtherText, isUneven, mayBeEscaped, textOf } from './xml-text.ts'

export const NO = 0
export const OPEN = 1
export const YES = 2

/** A part without parts of its own. */
export type Leaf = Extract<Node, { type: 'field' | 'text' | 'regex' }>
export interface Plan {
  node: Node
  /** What is known of each event, for each leaf. */
  marks: Map<Node, Uint8Array>
  /** The leaves that need the file, and the events to read for them. */
  leaves: Leaf[]
  events: Uint32Array<ArrayBuffer>
}

/**
 * Works out what the index can tell. Null for an empty query; a QueryError for a wrong one.
 * What was read for the plan `before` is not read again, so changing one filter does not repeat a text search.
 */
export function planSearch(t: Trace, query: string, before?: Plan): Plan | null {
  const node = parseQuery(query)
  if (!node) return null
  const plan: Plan = { node, marks: new Map(), leaves: [], events: new Uint32Array(0) }
  const read = new Map(before?.leaves.map((leaf) => [keyOf(leaf), before.marks.get(leaf)!]))
  const visit = (n: Node) => {
    if (n.type === 'and' || n.type === 'or') n.parts.forEach(visit)
    else if (n.type === 'not') visit(n.part)
    else {
      const marks = n.type === 'field' ? fromIndex(t, n) : null
      if (!marks) plan.leaves.push(n)
      plan.marks.set(n, marks ?? read.get(keyOf(n))?.slice() ?? unread(t, n))
    }
  }
  visit(node)
  if (plan.leaves.length > 0) plan.events = openEvents(t, plan)
  return plan
}

/** What a leaf asks for, wherever it is in a query. */
const keyOf = (leaf: Leaf) => JSON.stringify({ ...leaf, from: 0, to: 0, wrapped: false })

function fromIndex(t: Trace, part: FieldPart): Uint8Array | null {
  const field = part.field[0] === '.' ? undefined : knownField(part.field)
  if (!field) return null
  const out = new Uint8Array(t.count)
  if ('text' in field) {
    const cells = t.text[field.text]
    const passes = textTest(part)
    const known = new Uint8Array(t.strings.length).fill(OPEN) // most values are on many events
    for (let i = 0; i < t.count; i++) {
      const id = cells[i]
      if (known[id] === OPEN) known[id] = passes(t.strings[id]) ? YES : NO
      out[i] = known[id]
    }
  } else if ('number' in field) {
    const passes = numberTest(part, field.read)
    for (let i = 0; i < t.count; i++) if (passes(field.number(t, i))) out[i] = YES
  } else {
    const states = part.values.map((v) => field.states[unquote(v).toLowerCase()])
    for (let i = 0; i < t.count; i++) if (states.some((is) => is(t, i)) !== (part.differs ?? false)) out[i] = YES
  }
  return out
}

/** Events without a page can't have a property on it. */
const HAS: Partial<Record<string, number>> = { primary: Flag.primary, param: Flag.param, local: Flag.locals }
function unread(t: Trace, leaf: Leaf): Uint8Array {
  const out = new Uint8Array(t.count).fill(OPEN)
  const flag = leaf.type === 'field' && HAS[referenceOf(leaf)?.scope ?? '']
  if (flag) for (let i = 0; i < t.count; i++) if (!(t.flags[i] & flag)) out[i] = NO
  return out
}

/**
 * What is known of each row for the whole query. A tree row stands for a begin
 * and its end, so a leaf holds for it when it holds for either.
 */
function evaluate(t: Trace, plan: Plan, mode: Mode): Uint8Array {
  const work = (n: Node): Uint8Array => {
    if (n.type === 'not') return work(n.part).map((m) => YES - m)
    if (n.type === 'and' || n.type === 'or') {
      const [out, ...others] = n.parts.map(work)
      for (const m of others) {
        if (n.type === 'and') for (let i = 0; i < out.length; i++) out[i] = Math.min(out[i], m[i])
        else for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], m[i])
      }
      return out
    }
    const marks = plan.marks.get(n)!
    const out = marks.slice()
    if (mode === 'table') return out
    const field = n.type === 'field' ? knownField(n.field) : undefined
    const atEnd = field && 'text' in field && FROM_END.has(field.text as TextColumn)
    for (let i = 0; i < t.count; i++) {
      const p = t.partner[i]
      if (p > i) out[i] = atEnd ? marks[p] : Math.max(marks[i], marks[p])
    }
    return out
  }
  return work(plan.node)
}

/** What is known of each row for the rest of a query, without what it asks of one field. Null when it asks nothing else. */
export function leftBy(t: Trace, plan: Plan, field: FieldId, mode: Mode): Uint8Array | null {
  const parts = clauses(plan.node).filter((c) => fieldOf(c) !== field)
  return parts.length > 0 ? evaluate(t, { ...plan, node: { type: 'and', parts, from: 0, to: 0 } }, mode) : null
}

/** Marks the rows found so far. */
export function hitRows(t: Trace, plan: Plan, mode: Mode): Uint8Array {
  const out = evaluate(t, plan, mode)
  for (let i = 0; i < t.count; i++) out[i] = out[i] === YES && isRow(t, mode, i) ? 1 : 0
  return out
}

/** The events to read: those that can still change the result, in the table or in the tree. */
function openEvents(t: Trace, plan: Plan): Uint32Array<ArrayBuffer> {
  const table = evaluate(t, plan, 'table')
  const tree = evaluate(t, plan, 'tree')
  const out = new Uint32Array(t.count)
  let n = 0
  for (let i = 0; i < t.count; i++) {
    const row = isRow(t, 'tree', i) ? i : t.partner[i]
    if (table[i] === OPEN || tree[row] === OPEN) out[n++] = i
  }
  return out.slice(0, n)
}

/** Where the events to read are, for the workers. */
export type SearchInput = Pick<Trace, 'store' | 'encoding' | 'offset' | 'length'>
export function inputOf(t: Trace, { events }: Plan): SearchInput {
  return { store: t.store, encoding: t.encoding, offset: events.map((i) => t.offset[i]), length: events.map((i) => t.length[i]) }
}

/** What was found in a run of the events to read: for each leaf, the places in that list where it holds. */
export interface Found {
  from: number
  to: number
  hits: number[][]
}
export function addFound(plan: Plan, { from, to, hits }: Found) {
  plan.leaves.forEach((leaf, k) => {
    const marks = plan.marks.get(leaf)!
    for (let at = from; at < to; at++) marks[plan.events[at]] = NO
    for (const at of hits[k]) marks[plan.events[at]] = YES
  })
}

const BATCH = 2 << 20
/** Reading on is faster than starting again for a gap up to this size. */
const GAP = 256 << 10

/**
 * Tests the leaves on every event of `t`. Workers share the file by striding:
 * worker k of n takes every nth batch, so early hits come from the start of
 * the file whatever the worker count.
 */
export async function searchEvents(t: SearchInput, leaves: Leaf[], worker: number, workers: number, onBatch: (found: Found) => void): Promise<void> {
  const count = t.offset.length
  const decoder = new TextDecoder(t.encoding)
  const tests = leaves.map(testOf)

  for (let from = 0, batch = 0; from < count; batch++) {
    const start = t.offset[from]
    let to = from + 1
    let end = start + t.length[from]
    for (; to < count && t.offset[to] - end <= GAP && t.offset[to] + t.length[to] - start <= BATCH; to++) end = t.offset[to] + t.length[to]
    if (batch % workers === worker) {
      const bytes = await readStore(t.store, start, end)
      const hits: number[][] = leaves.map(() => [])
      const text = decoder.decode(bytes)
      const low = text.toLowerCase()
      // Test the whole batch at once; only look closer when something can be there.
      const likely = tests.flatMap((test, k) => (test.couldHold(low) ? [k] : []))
      // With one byte for each character, which is usual, events can be cut from what was decoded.
      const plain = text.length === bytes.length && low.length === text.length
      for (let i = from; likely.length > 0 && i < to; i++) {
        const at = t.offset[i] - start
        const xml = plain ? text.slice(at, at + t.length[i]) : decoder.decode(bytes.subarray(at, at + t.length[i]))
        const lowXml = plain ? low.slice(at, at + t.length[i]) : xml.toLowerCase()
        const close = likely.filter((k) => tests[k].couldHold(lowXml))
        const properties = close.filter((k) => 'reference' in tests[k])
        for (const k of close) {
          const test = tests[k]
          if (!('reference' in test) && test.holds(xml, lowXml)) hits[k].push(i)
        }
        if (properties.length > 0) for (const k of findProperties(xml, properties, tests as PropertyTest[])) hits[k].push(i)
      }
      release(bytes)
      onBatch({ from, to, hits })
    }
    from = to
  }
}

/** A leaf made ready to run. */
type Test = {
  /** Cheap to check, from XML in lower case. When it says no, the leaf does not hold. */
  couldHold: (low: string) => boolean
} & ({ holds: (xml: string, low: string) => boolean } | PropertyTest)
interface PropertyTest {
  couldHold: (low: string) => boolean
  reference: Reference
  passes: (value: string) => boolean
}

function testOf(leaf: Leaf): Test {
  // A text is found as the file has it, and as it is shown.
  if (leaf.type === 'text') {
    const wanted = leaf.text.toLowerCase()
    const escaped = mayBeEscaped(wanted)
    return {
      couldHold: (low) => low.includes(wanted) || escaped(low),
      holds: (xml, low) => low.includes(wanted) || textOf(xml).toLowerCase().includes(wanted),
    }
  }
  if (leaf.type === 'regex') {
    const pattern = new RegExp(leaf.source, 'i')
    return { couldHold: () => true, holds: (xml) => pattern.test(xml) || (hasOtherText(xml) && pattern.test(textOf(xml))) }
  }
  const reference = referenceOf(leaf)!
  const names = reference.steps.flatMap((s) => (s.literal === undefined ? [] : [s.literal]))
  const needles = leaf.differs || leaf.order ? [] : leaf.values.map(needleOf)
  const any = needles.length === 0 || needles.includes('')
  return {
    couldHold: (low) => names.every((s) => low.includes(s)) && (any || needles.some((s) => low.includes(s)) || isUneven(low)),
    reference,
    passes: textTest(leaf),
  }
}

/** The longest part of a wanted value that XML has no names for, or '' when there is none. */
function needleOf(raw: string): string {
  if (raw[0] === '/' && !isExact(raw)) return ''
  const literal = raw.split(/("(?:\\.|[^"\\])*")|\*/).filter(Boolean).map(unquote) // prettier-ignore
  return literal.flatMap((s) => s.toLowerCase().match(/[a-z0-9 _.,:;@/-]+/g) ?? []).reduce((a, b) => (b.length > a.length ? b : a), '')
}

/** Which of some property tests hold for an event. */
function findProperties(xml: string, among: number[], tests: PropertyTest[]): number[] {
  const found: number[] = []
  eachValue(xml, (place, text) => {
    for (const k of among) {
      if (refersTo(tests[k].reference, place) && !found.includes(k) && tests[k].passes(text().trim())) found.push(k)
    }
    return found.length === among.length // the rest of the event can't change this
  })
  return found
}
