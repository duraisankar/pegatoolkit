/**
 * What a query can ask of an event by name, all of it from the index. Any
 * other name is a property of the event or its pages, for properties.ts. A
 * name here hides that property unless it has a dot before it, so add few.
 */
import { BEGIN, END, EVENT_TYPES } from './event-types.ts'
import { lineOf } from './extract.ts'
import { PROBLEM } from './filter.ts'
import { Flag, type TextColumn, type Trace } from './trace.ts'

/** The lowest and highest number that a typed one stands for: `16:43` is a whole minute. */
type Span = [from: number, to: number]
interface Named {
  id: string
  label: string
  /** Other names the query accepts. */
  also?: string[]
}
/** A field is a text column of the index, a number, or one of a few named states. */
export type Field = Named & (
  | { text: TextColumn }
  /** The number of an event, NaN when it has none, and how to read a typed one. `example` is for a typing error. */
  | { number: (t: Trace, i: number) => number; read: (typed: string) => Span | null; example: string }
  | { states: Record<string, (t: Trace, i: number) => boolean> }
)

const count = (typed: string): Span | null => (/^\d+$/.test(typed) ? [Number(typed), Number(typed)] : null)

const scaled = (units: Record<string, number>, within = 0) => (typed: string): Span | null => {
  const [, digits, unit] = /^(\d+\.?\d*|\.\d+)([a-z]*)$/i.exec(typed) ?? []
  const scale = units[unit?.toLowerCase()]
  return scale === undefined ? null : [Number(digits) * scale - within, Number(digits) * scale + within]
}
// Pega gives whole milliseconds, and own times are the result of a subtraction.
const seconds = scaled({ '': 1, s: 1, ms: 0.001, m: 60 }, 0.0004)
const bytes = scaled({ '': 1, b: 1, kb: 1e3, mb: 1e6, gb: 1e9 })

const DAY = 86_400_000
/** A time of day, as in the grid. */
function clock(typed: string): Span | null {
  const [, h, m, s, ms] = /^(\d\d?):(\d\d)(?::(\d\d)(?:\.(\d{1,3}))?)?$/.exec(typed) ?? []
  if (h === undefined) return null
  const from = Number(h) * 3_600_000 + Number(m) * 60_000 + Number(s ?? 0) * 1000 + Number((ms ?? '').padEnd(3, '0'))
  return [from, from + (s === undefined ? 60_000 : ms === undefined ? 1000 : 10 ** (3 - ms.length)) - 1]
}

const known = (v: number) => (v === -1 ? NaN : v)
const flag = (bits: number) => (t: Trace, i: number) => (t.flags[i] & bits) !== 0
const ALERT = EVENT_TYPES.findIndex((e) => e.special === 'alert')

export const FIELDS = [
  { id: 'type', label: 'Type of event', text: 'type' },
  { id: 'name', label: 'Name of the rule or query', text: 'name' },
  { id: 'status', label: 'Status', text: 'status' },
  {
    id: 'is',
    label: 'State, such as is=problem',
    states: {
      problem: flag(PROBLEM), failed: flag(Flag.fail), warning: flag(Flag.warn), exception: flag(Flag.exception),
      alert: (t, i) => t.typeIndex[i] === ALERT,
      messages: flag(Flag.messages), unmatched: flag(Flag.unmatched), incomplete: flag(Flag.corrupt),
      begin: (t, i) => t.kind[i] === BEGIN, end: (t, i) => t.kind[i] === END,
    },
  },
  { id: 'elapsed', label: 'Total time in seconds', number: (t, i) => known(t.elapsed[i]), read: seconds, example: '0.5 or 500ms' },
  { id: 'own', label: 'Own time in seconds', number: (t, i) => t.own[i], read: seconds, example: '0.5 or 500ms' },
  { id: 'children', label: 'Time in children, in seconds', number: (t, i) => t.children[i], read: seconds, example: '0.5 or 500ms' },
  { id: 'method', label: 'Step method', also: ['stepMethod'], text: 'stepMethod' },
  { id: 'stepPage', label: 'Step page', also: ['page'], text: 'stepPage' },
  { id: 'step', label: 'Step number', text: 'step' },
  { id: 'event', label: 'Event name', also: ['eventName'], text: 'eventName' },
  { id: 'ruleset', label: 'Ruleset and version', text: 'ruleset' },
  { id: 'time', label: 'Time of day (GMT)', number: (t, i) => t.time[i] % DAY, read: clock, example: '16:43 or 16:43:10' },
  { id: 'line', label: 'Line number', number: lineOf, read: count, example: '120' },
  { id: 'size', label: 'Size of the event', number: (t, i) => t.length[i], read: bytes, example: '50000 or 50KB' },
  { id: 'thread', label: 'Thread', text: 'thread' },
  { id: 'requestor', label: 'Requestor', text: 'requestor' },
  { id: 'interaction', label: 'Interaction', text: 'interaction' },
  { id: 'ruleNo', label: 'Rule number', text: 'ruleNo' },
  { id: 'dxId', label: 'DX API interaction', text: 'dxId' },
  { id: 'dxPath', label: 'DX API path', text: 'dxPath' },
  { id: 'node', label: 'Node', text: 'node' },
] as const satisfies Field[] // prettier-ignore

export type KnownId = (typeof FIELDS)[number]['id']
/** A property starts with a dot, as in Pega. */
export type FieldId = KnownId | `.${string}`

/** The field that asks for what a column shows. */
export const fieldFor = (col: TextColumn): KnownId => FIELDS.find((f: Field) => 'text' in f && f.text === col)!.id

const NAMES = new Map<string, Field & { id: KnownId }>(FIELDS.flatMap((f: Field) => [f.id, ...(f.also ?? [])].map((n): [string, Field & { id: KnownId }] => [n.toLowerCase(), f as Field & { id: KnownId }])))
/** The field with a name, in any letter case. */
export const knownField = (name: string) => NAMES.get(name.toLowerCase())
