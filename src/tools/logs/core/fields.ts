/**
 * What is known about an entry besides its time and text. One list for the
 * query language, the facets, the columns, the details and the CSV.
 */
export interface Field {
  id: string
  /** Name in sentences and headings. */
  label: string
  /** Other names the query accepts. */
  also?: string[]
  /** Shown as a facet, open at first or closed. */
  facet?: 'open' | 'closed'
  /** Following it shows all that one requestor, user or thread did. */
  follow?: boolean
  /** Another spelling a query may use for a value, such as a class without its package. */
  short?: (value: string) => string
}

const lastPart = (v: string) => v.slice(v.lastIndexOf('.') + 1)

export const FIELDS = [
  { id: 'level', label: 'Level', also: ['severity', 'log_level'], facet: 'open' },
  { id: 'node', label: 'Node', also: ['pod'], facet: 'open' },
  { id: 'exception', label: 'Exception', facet: 'open', short: lastPart },
  { id: 'app', label: 'Application', also: ['application'], facet: 'open' },
  { id: 'logger', label: 'Logger', facet: 'open', short: lastPart },
  { id: 'cause', label: 'Root cause', facet: 'closed' },
  { id: 'rule', label: 'Rule in stack', also: ['rules'], facet: 'closed', short: (v) => v.replace(/ \([^)]*\)$/, '') },
  { id: 'user', label: 'User', also: ['operator'], facet: 'closed', follow: true },
  { id: 'service', label: 'REST service', facet: 'closed' },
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
  if (/^(FATAL|ERROR|SEVERE|ALERT)$/i.test(level)) return 'error'
  if (/^WARN/i.test(level)) return 'warn'
  return /^(DEBUG|TRACE|FINE)/i.test(level) ? 'debug' : 'info'
}
