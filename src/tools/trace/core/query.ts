/**
 * The query language of src/shared/core/query.ts for trace events:
 *
 *   type=Step elapsed>0.5 NOT method=Call
 *   primary.pyStatusWork=Open param.OrderID=O-1* "text anywhere"
 *
 * This file says what the names and values mean. search.ts finds the events.
 */
import { clauses, type FieldNode, matcher, type Node as LanguageNode, type Order, QueryError, queryLanguage, unquote } from '#shared/core/query.ts'
import { type Field, type FieldId, knownField } from './fields.ts'
import { isReference, type Reference, readReference } from './properties.ts'

export type Node = LanguageNode<FieldId, 'any'>
export type FieldPart = FieldNode<FieldId>

export const { parseQuery, picked, setField, excludeValue, highlights, valueAt } = queryLanguage<FieldId, 'any'>({
  fieldNamed: (name) => knownField(name)?.id ?? (isReference(name) ? `.${name.replace(/^\./, '')}` : undefined),
  // With another dot in it, as in `primary.pyLabel`, a name can't be taken for a field.
  written: (field) => (field.includes('.', 1) ? field.replace(/^\./, '') : field),
  places: {},
  anywhere: 'any',
  wild: '[^\\s<]*', // not across tags
  compares: true,
  // Any name can be a property, so what only looks like one is told by its value: `https:`, `abc==` or `List<String>`.
  isField: (field, sign, value) => field[0] !== '.' || (sign !== ':' && value !== '' && (!/[<>]/.test(sign) || isOrdered(unquote(value)))),
  check(part) {
    const field = part.field[0] === '.' ? undefined : knownField(part.field)
    if (!field) return
    const values = part.values.map(unquote)
    if ('states' in field) {
      const wrong = part.order ? '' : values.find((v) => !Object.hasOwn(field.states, v.toLowerCase()))
      if (wrong !== undefined) throw new QueryError(`Use ${field.id}= with one of these: ${Object.keys(field.states).join(', ')}.`)
    } else if ('number' in field) {
      if (values.some((v) => !field.read(v) && (v !== '*' || part.order))) throw new QueryError(`${field.id} needs a value such as ${field.example}.`)
    } else if (part.order && !isOrdered(values[0])) throw new QueryError(`${field.id}${part.order} needs a number.`)
  },
})

/** The property a part asks for, or null when it asks for a field of the index. */
export const referenceOf = (part: FieldPart): Reference | null => (part.field[0] === '.' ? readReference(part.field) : null)

/** Java writes large and small ones as 1.0E7. */
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i
/** The start of a Pega date and time: 20261222, or 20261222T1332. */
const DATE = /^\d{8}(?:T[\d.]*)?$/i
const isOrdered = (wanted: string) => NUMBER.test(wanted) || DATE.test(wanted)

const compare = (order: Order, below: boolean, above: boolean) => (order === '<' ? below : order === '<=' ? !above : order === '>' ? above : !below)

/** Whether a text passes what a part asks for. */
export function textTest({ values, differs, order }: FieldPart): (value: string) => boolean {
  if (order) {
    const wanted = unquote(values[0]).toUpperCase()
    return (v) => {
      if (NUMBER.test(v) && NUMBER.test(wanted)) return compare(order, Number(v) < Number(wanted), Number(v) > Number(wanted))
      if (!DATE.test(wanted) || !/^\d{8}T\d{6}/i.test(v)) return false
      const start = v.slice(0, wanted.length).toUpperCase() // so that a day covers all its times
      return compare(order, start < wanted, start > wanted)
    }
  }
  const passes = matcher(values)
  return differs ? (v) => v !== '' && !passes(v) : passes
}

/** Tells which values of a field a query picks by themselves. Null when it picks none, or only leaves some out. */
export function pickTest(query: Node, field: FieldId): ((value: string) => boolean) | null {
  const tests = clauses(query).flatMap((c) => (c.type === 'field' && c.field === field && !c.differs ? [textTest(c)] : []))
  return tests.length > 0 ? (v) => tests.every((passes) => passes(v)) : null
}

/** Whether a number passes what a part asks for. One that is not known never does. */
export function numberTest({ values, differs, order }: FieldPart, read: Extract<Field, { number: unknown }>['read']): (value: number) => boolean {
  const spans = values.map((v): [number, number] => read(unquote(v)) ?? [-Infinity, Infinity])
  const passes = (v: number) => spans.some(([from, to]) => (order ? compare(order, v < from, v > to) : v >= from && v <= to))
  return (v) => !Number.isNaN(v) && passes(v) !== (differs ?? false)
}

/** A property that a query wants to find, and which of its values. */
export interface Wanted {
  reference: Reference
  passes: (value: string) => boolean
}
/** The properties that a query asks for, but not those after a NOT. For showing what was found. */
export function wantedProperties(q: string): Wanted[] {
  const out: Wanted[] = []
  const visit = (n: Node) => {
    if (n.type === 'and' || n.type === 'or') n.parts.forEach(visit)
    else if (n.type === 'field' && n.field[0] === '.') out.push({ reference: readReference(n.field), passes: textTest(n) })
  }
  try {
    const node = parseQuery(q)
    if (node) visit(node)
  } catch {
    // Not a query that was run.
  }
  return out
}
