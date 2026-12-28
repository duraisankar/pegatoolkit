import type { ColumnInfo } from '#shared/core/columns.ts'
import { END, EVENT_TYPES } from '../core/event-types.ts'
import { lineOf } from '../core/extract.ts'
import { FROM_END, type Mode, sourceOf } from '../core/filter.ts'
import { Flag, type TextColumn, type Trace } from '../core/trace.ts'

/** Grid column registry. Add an entry to add a column. */
export interface Column extends ColumnInfo {
  width: number
  /** Set for a column that gives way, down to this width, when there is little room. */
  min?: number
  /** Set for filterable columns: where its text lives. */
  text?: TextColumn
  value: (t: Trace, mode: Mode, row: number) => string
  numeric?: boolean
  dxOnly?: boolean
}

export const seconds = (v: number) => (Number.isNaN(v) ? '' : v.toFixed(3))
const total = (v: number) => (v < 0 ? '' : seconds(v))
const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, timeZone: 'UTC',
}) // prettier-ignore
export const time = (ms: number) => (Number.isNaN(ms) ? '' : clock.format(ms))
const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' })
export const day = (ms: number) => (Number.isNaN(ms) ? '' : `${date.format(ms)} GMT`)
export const bytes = (n: number) =>
  n < 1e3 ? `${n} B` : n < 1e6 ? `${(n / 1e3).toFixed(1)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`

/** Where an event is, and its size. */
export const placeOf = (t: Trace, i: number) => `Line ${lineOf(t, i)}, ${bytes(t.length[i])}`

const text = (id: TextColumn, label: string, width: number, more: Partial<Column> = {}): Column => ({
  id,
  label,
  width,
  text: id,
  value: (t, mode, row) => t.strings[t.text[id][sourceOf(t, mode, row, FROM_END.has(id))]],
  ...more,
})
const number = (id: string, label: string, width: number, value: Column['value'], more: Partial<Column> = {}): Column => ({
  id, label, width, value, numeric: true, ...more,
}) // prettier-ignore

export const COLUMNS: Column[] = [
  // First those that Pega's own Tracer shows, in its order.
  number('line', 'Line', 72, (t, _, i) => String(lineOf(t, i)), { initial: true }),
  text('thread', 'Thread', 110, { initial: true }),
  text('interaction', 'Interaction', 112, { initial: true }),
  text('ruleNo', 'Rule no.', 96, { initial: true }),
  text('stepMethod', 'Step method', 150, { initial: true }),
  text('stepPage', 'Step page', 160, { initial: true }),
  text('step', 'Step', 72, { initial: true }),
  text('status', 'Status', 100, { initial: true }),
  text('type', 'Type', 150, { initial: true }),
  number('elapsed', 'Total (s)', 80, (t, m, i) => total(t.elapsed[sourceOf(t, m, i, true)]), { initial: true }),
  text('name', 'Name', 360, {
    initial: true,
    value: (t, _, i) => t.strings[t.text.name[i]] || t.strings[t.text.eventName[i]],
  }),
  text('ruleset', 'Ruleset', 160, { initial: true }),
  number('own', 'Own (s)', 80, (t, m, i) => seconds(t.own[sourceOf(t, m, i, true)])),
  number('children', 'Children (s)', 96, (t, m, i) => seconds(t.children[sourceOf(t, m, i, true)])),
  number('time', 'Time (GMT)', 104, (t, _, i) => time(t.time[i])),
  text('eventName', 'Event name', 150),
  text('requestor', 'Requestor', 160),
  number('size', 'Size', 80, (t, _, i) => bytes(t.length[i])),
  text('dxId', 'DX API interaction', 160, { dxOnly: true, initial: true }),
  text('dxPath', 'DX API path', 200, { dxOnly: true, initial: true }),
  text('node', 'Node', 200),
]

/** Only for the list of unmatched events. */
export const MISSING: Column = { id: 'missing', label: 'Missing', width: 80, value: (t, _, i) => (t.kind[i] === END ? 'Begin' : 'End') }

/** A short title for one row. Steps share their activity's name, so their method tells more. */
export function titleOf(t: Trace, row: number): string {
  const cell = (id: TextColumn) => t.strings[t.text[id][row]]
  const step = EVENT_TYPES[t.typeIndex[row]].name === 'Step' && cell('stepMethod')
  return step ? `${cell('step')} ${step}`.trim() : cell('name') || cell('eventName') || cell('type')
}

/** The waterfall's own columns. The last one is drawn as bars, not text. */
export const TIMELINE = 'timeline'
export const WATERFALL: Column[] = [
  ...['line', 'name', 'type', 'elapsed'].map((id) => COLUMNS.find((c) => c.id === id)!).map((c) => (c.id === 'name' ? { ...c, min: 200 } : c)),
  { id: TIMELINE, label: 'Timeline', width: 220, value: () => '' },
]
export const TONE = { plain: 'bg-plain', rule: 'bg-rule', db: 'bg-db', alert: 'bg-alert', async: 'bg-async' }
/** What the tones mean, for the legend. Problems have their own colours. */
export const TONES = [['plain', 'Steps and activities'], ['rule', 'Other rules'], ['db', 'Database'], ['async', 'Background'], ['alert', 'Alerts']] as const // prettier-ignore
export const FILL = { bad: 'bg-bad', warn: 'bg-warn', alert: 'bg-alert' }

export type Severity = 'bad' | 'warn' | 'alert' | null
const ALERT = EVENT_TYPES.findIndex((e) => e.special === 'alert')
export const severity = (flags: number, typeIndex = 0): Severity =>
  flags & (Flag.fail | Flag.exception) ? 'bad' : flags & Flag.warn ? 'warn' : typeIndex === ALERT ? 'alert' : null
export const INK = { bad: 'text-bad', warn: 'text-warn', alert: 'text-alert' }
/** The status cell in a grid. A failure fills it, so that it stands out in a selected row too. */
export const STATUS = { bad: 'bg-bad text-page font-semibold', warn: 'text-warn font-semibold', alert: 'text-alert font-semibold' }
/** Messages of a page, and the step page cell of a page that has any. It has its own ink, as links and dimmed rows are hard to read on it. */
export const MESSAGES = 'bg-message text-ink'
export const ROW_TINT = { bad: 'bg-bad-row', warn: 'bg-warn-row', alert: 'bg-alert-row' }
/** A coloured left edge, which stays visible when the row is selected. */
export const EDGE = {
  bad: 'shadow-[inset_3px_0_var(--color-bad)]',
  warn: 'shadow-[inset_3px_0_var(--color-warn)]',
  alert: 'shadow-[inset_3px_0_var(--color-alert)]',
}

export function flagNote(flags: number): string {
  return [
    flags & Flag.unmatched && 'No matching begin or end in this file',
    flags & Flag.corrupt && 'The end of this event is missing in the file',
    flags & Flag.messages && 'Page has messages',
  ].filter(Boolean).join('. ') // prettier-ignore
}
