import { FIELD, FIELDS, type FieldId, KINDS, kindOf } from '../core/fields.ts'

/** Columns the list can show after the time, in this order. */
export interface LogColumn {
  id: FieldId | 'message'
  label: string
  width: number
  initial?: boolean
}
const WIDTHS: Partial<Record<FieldId, number>> = { level: 68, log: 150, node: 200, alert: 100, activity: 220, event: 200, run: 220, tier: 100, app: 150, logger: 220, user: 130, requestor: 280, request: 280, exception: 260, cause: 320, rule: 260, service: 220, connector: 260, file: 260, hash: 200, thread: 170 }
const FIRST: FieldId[] = ['level', 'log', 'node', 'logger']
/** `severalLogs` when the files are of several kinds, as only then the column for that says anything. */
export const columnsFor = (severalLogs: boolean): LogColumn[] => [
  ...[...FIRST, ...FIELDS.map((f) => f.id).filter((id) => !FIRST.includes(id) && id !== 'group')].map((id) => ({
    id,
    label: FIELD[id].label,
    width: WIDTHS[id] ?? 130,
    initial: FIRST.includes(id) && (id !== 'log' || severalLogs),
  })),
  // Takes the spare room, and at least this width.
  { id: 'message', label: 'Message', width: 200, initial: true },
]
export const TIME_WIDTH = 168

/** A value in little room: class names without their package, and pods without the hash they share with others. */
export function brief(id: FieldId, value: string): string {
  if (id === 'logger' || id === 'exception') return FIELD[id].short!(value)
  if (id === 'node') return value.replace(/^([a-z][\w-]*?)-[\da-f]{6,10}-([a-z\d]{5})$/, '$1-…-$2')
  if (id === 'activity') return FIELD[id].short!(value)
  if (id === 'connector') return value.replace(/^Rule-Connect-/, '')
  return value
}

const rank = (level: string) => KINDS.indexOf(kindOf(level))
/** The values of a filter: levels by how bad they are, others as they come. */
export const sorted = <V extends { value: string }>(id: FieldId, values: V[]) => (id === 'level' ? values.sort((a, b) => rank(a.value) - rank(b.value)) : values)
