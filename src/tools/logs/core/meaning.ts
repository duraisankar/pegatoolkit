/** What parts of a log mean to a Pega developer. */

export interface Context {
  host: string
  ip: string
  service: string
  request: string
  connector: string
}

const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[\da-f]*:[\da-f:.]+)$/i
const ID = /^[A-Z\d]{30,40}$/

/**
 * Reads the part of a line that says where a request came from, such as
 * `host|10.0.0.1|Rest|application|v2|cases_var<hash>|<request ID>`. Pega adds
 * a connector's rule at the end while that runs.
 */
export function readContext(context: string): Context {
  const out: Context = { host: '', ip: '', service: '', request: '', connector: '' }
  if (!context) return out
  const service: string[] = []
  const parts = context.split('|')
  parts.forEach((part, i) => {
    if (!part) return
    if (part.startsWith('Rule-Connect-')) out.connector = part
    else if (IP.test(part)) out.ip = part
    else if (ID.test(part)) out.request = part
    else if (i === 0 && parts.length > 1) out.host = part
    else service.push(part)
  })
  // Without the hash that Pega adds to an endpoint's name.
  out.service = service.join('/').replace(/^Rest\//, '').replace(/[\da-f]{32}$/, '')
  return out
}

const REQUESTORS: Record<string, string> = { H: 'Browser', B: 'Batch', A: 'Service', P: 'Portal' }
/** Pega starts a requestor's ID with a letter for its kind. */
export const requestorType = (id: string) => (ID.test(id) ? (REQUESTORS[id[0]] ?? 'Other') : '')

/** The node a file is from: its name without what all PegaRULES logs share. Else its folder, or the name itself. */
export function nodeOf(path: string): string {
  const parts = path.split(/[\\/]/)
  const name = parts.pop()!
  const plain = name.replace(/\.(log|txt|gz)\b.*$/i, '')
  const own = plain.replace(/PegaRULES.*$/i, '').replace(/[._-]+$/, '').replace(/\.pega[\w-]*-tomcat$/, '') // the container
  return own || parts.pop() || plain
}

/** The kind of node, from the name Kubernetes gives a pod: `pega-web` of `pega-web-f9dfd5d5c-8zl6l`. */
export function tierOf(node: string): string {
  return /^([a-z][\w-]*?)-(?:[\da-f]{6,10}-[a-z\d]{5}|\d+)$/.exec(node)?.[1] ?? ''
}

export interface Health {
  /** Bytes. */
  total: number
  free: number
  requestors: number
  threads: number
}

export interface Body {
  exception: string
  /** The last "Caused by" line. */
  cause: string
  /** Pega rules in the stack, from the innermost out. */
  rules: string[]
  health: Health | null
}

const EXCEPTION = /^(?:Caused by: )?((?:[a-z][\w$]*\.)+[A-Z][\w$]*(?:Exception|Error|Throwable|Failure|Interrupt)[\w$]*)(?=[:\s]|$)/m
const CAUSE = /^Caused by: ((?:[\w$]+\.)+[\w$]+.*)$/gm
const CAUSE_LENGTH = 300

/** Reads the lines below an entry's first one. */
export function readBody(text: string): Body {
  const out: Body = { exception: '', cause: '', rules: [], health: null }
  if (text.includes('Total memory:')) {
    const number = (label: string) => Number(new RegExp(`^${label}: ([\\d,.]+)`, 'm').exec(text)?.[1].replace(/\D/g, '') ?? NaN)
    out.health = { total: number('Total memory'), free: number('Free memory'), requestors: number('Requestor count'), threads: number('Current number of threads') }
  }
  out.exception = EXCEPTION.exec(text)?.[1] ?? ''
  if (text.includes('Caused by: ')) for (const m of text.matchAll(CAUSE)) out.cause = m[1].slice(0, CAUSE_LENGTH).trimEnd()
  if (text.includes(GENERATED)) {
    const rules = new Set<string>()
    for (const m of text.matchAll(FRAME)) {
      const rule = readFrame(m[0])
      if (rule) rules.add(`${rule.name} (${rule.type})`)
    }
    out.rules = [...rules]
  }
  return out
}

const GENERATED = 'com.pegarules.generated.'
const FRAME = /com\.pegarules\.generated\.[\w$.]+/g
const TYPES: Record<string, string> = {
  activity: 'Activity',
  model: 'Data Transform',
  datatransform: 'Data Transform',
  when: 'When',
  flow: 'Flow',
  flowaction: 'Flow Action',
  automation: 'Automation',
  navigation: 'Navigation',
  html_harness: 'Harness',
  html_section: 'Section',
  html_fragment: 'HTML Fragment',
  policycondition: 'Policy Condition',
  xml: 'XML',
}

export interface RuleFrame {
  name: string
  type: string
  /** Step of an activity, or empty. */
  step: string
}

/** The Pega rule behind a stack frame, from the class Pega generated for it. Null for other frames. */
export function readFrame(line: string): RuleFrame | null {
  const m = /com\.pegarules\.generated\.(?:([a-z][\w]*)\.)?([\w$]+)\.([\w$]+)/.exec(line)
  if (!m) return null
  const [, kind, unit, method] = m
  const name = unit
    .replace(/_+(?:[\da-f]{32}|\d{5,})$/, '') // the hash of the generated class
    .replace(/_\d{6}$/, '') // a library's version
    .replace(/^ra_[a-z]+_/, '')
  if (!name) return null
  const type = kind ? (TYPES[kind] ?? kind.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())) : 'Function'
  return { name, type, step: /^step(\d+)_/.exec(method)?.[1] ?? '' }
}
