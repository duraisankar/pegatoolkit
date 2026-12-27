/**
 * What is known about an entry besides its time and text. One list for the
 * query language, the facets, the columns and the details.
 */
export interface Field {
  id: string
  /** Name in sentences and headings. */
  label: string
  /** Other names the query accepts. */
  also?: string[]
  /** Shown as a facet, open at first or closed. */
  facet?: 'open' | 'closed'
  /** Following it shows all that one requestor, user, thread or run did. */
  follow?: boolean
  /** Its values are numbers, which `<` and `>` compare. */
  number?: boolean
  /** Another spelling a query may use for a value, such as a class without its package. */
  short?: (value: string) => string
}

const lastPart = (v: string) => v.slice(v.lastIndexOf('.') + 1)

export const FIELDS = [
  { id: 'level', label: 'Level', also: ['severity', 'log_level'], facet: 'open' },
  { id: 'log', label: 'Log', also: ['sourcetype'], facet: 'open' },
  { id: 'node', label: 'Node', also: ['pod'], facet: 'open' },
  { id: 'exception', label: 'Exception', facet: 'open', short: lastPart },
  { id: 'app', label: 'Application', also: ['application'], facet: 'open' },
  { id: 'logger', label: 'Logger', facet: 'open', short: lastPart },
  { id: 'cause', label: 'Root cause', facet: 'closed' },
  { id: 'rule', label: 'Rule in stack', also: ['rules'], short: (v) => v.replace(/ \([^)]*\)$/, '') },
  { id: 'user', label: 'User', also: ['operator'], facet: 'closed', follow: true },
  { id: 'alert', label: 'Alert ID', facet: 'closed' },
  { id: 'kpi', label: 'Alert KPI value', number: true },
  { id: 'activity', label: 'First activity', short: (v) => v.slice(v.indexOf(':') + 1) },
  { id: 'event', label: 'Event', facet: 'closed' },
  { id: 'outcome', label: 'Outcome', facet: 'closed' },
  { id: 'run', label: 'Data flow run', facet: 'closed', follow: true },
  { id: 'service', label: 'Service', facet: 'closed' },
  { id: 'connector', label: 'Connector', facet: 'closed', short: lastPart },
  { id: 'requestor', label: 'Requestor', facet: 'closed', follow: true },
  { id: 'requestorType', label: 'Requestor type', facet: 'closed' },
  { id: 'request', label: 'Request ID', follow: true },
  { id: 'ip', label: 'Client IP', facet: 'closed' },
  { id: 'host', label: 'Host', facet: 'closed' },
  { id: 'thread', label: 'Java thread', facet: 'closed', follow: true },
  { id: 'pegaThread', label: 'Pega thread', facet: 'closed' },
  { id: 'tenant', label: 'Tenant' },
  { id: 'tier', label: 'Node type', facet: 'closed' },
  { id: 'file', label: 'File', also: ['source'], facet: 'closed' },
  { id: 'hash', label: 'Exception hash' },
  { id: 'group', label: 'Group' },
] as const satisfies Field[]

export type FieldId = (typeof FIELDS)[number]['id']
export const FIELD: Record<FieldId, Field> = Object.fromEntries(FIELDS.map((f) => [f.id, f])) as Record<FieldId, Field>

const NAMES = new Map<string, FieldId>(FIELDS.flatMap((f: Field) => [f.id, ...(f.also ?? [])].map((n) => [n.toLowerCase(), f.id as FieldId])))
/** The field a query means by a name, in any letter case. */
export const fieldNamed = (name: string) => NAMES.get(name.toLowerCase())

/** Levels by how bad they are, and the four kinds they are drawn as. */
export const KINDS = ['error', 'warn', 'info', 'debug'] as const
export type Kind = (typeof KINDS)[number]
export function kindOf(level: string): Kind {
  if (/^(FATAL|ERROR|SEVERE)$/i.test(level)) return 'error'
  // Most alerts say that something took longer than it should.
  if (/^(WARN|ALERT$)/i.test(level)) return 'warn'
  return /^(DEBUG|TRACE|FINE)/i.test(level) ? 'debug' : 'info'
}
