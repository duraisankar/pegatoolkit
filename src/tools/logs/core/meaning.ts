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
/** What a listener adds for each file it reads. */
const RUN = /^-?\d+\.\d+$/
/** The same for bytes. */
export function isId(b: Uint8Array, from: number, to: number): boolean {
  if (to - from < 30 || to - from > 40) return false
  for (let i = from; i < to; i++) if (!((b[i] >= 48 && b[i] <= 57) || (b[i] >= 65 && b[i] <= 90))) return false
  return true
}

/**
 * Reads the part of a line that says where a request came from, such as
 * `host|10.0.0.1|Rest|application|v2|cases_var<hash>|<request ID>`. Pega adds
 * a connector's rule at the end while that runs. Services other than REST have
 * no host, as in `Java|<package>|<class>|<method>`.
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
    // Without an address after it, it is the kind of a service, such as Java, or a listener.
    else if (i === 0 && (IP.test(parts[1] ?? '') || parts[1] === 'null')) out.host = part
    else if (part !== 'null' && !RUN.test(part)) service.push(part)
  })
  // Without the hash that Pega adds to an endpoint's name.
  out.service = service.join('/').replace(/^Rest\//, '').replace(/[\da-f]{32}$/, '')
  return out
}

/** Pega logs this right after an exception, with the hash behind it. It is kept as a field of that entry. */
export const HASHED = 'The EXCEPTION-HASH generated for this exception is: '

const REQUESTORS: Record<string, string> = { H: 'Browser', B: 'Batch', A: 'Service', P: 'Portal' }
/** Pega starts a requestor's ID with a letter for its kind. */
export const requestorType = (id: string) => (ID.test(id) ? (REQUESTORS[id[0]] ?? 'Other') : '')

/** The logs that Pega writes, by the start of their file's name. A name comes before one that it starts with. */
const LOGS = ['PegaRULES-ALERTSECURITY', 'PegaRULES-ALERT', 'PegaRULES-SECURITYEVENT', 'PegaRULES', 'PegaMOBILEBUILD', 'PegaMOBILE', 'PegaCLUSTER', 'PegaDATAFLOW', 'PegaBIX'] as const
const LOG = new RegExp(`^(.*)(${LOGS.join('|')})(.*)$`, 'i')

/** The parts of a path, and of the file's name without its ending: before the name of the log, that name, and after it. */
function readName(path: string) {
  const folders = path.split(/[\\/]/)
  const plain = folders.pop()!.replace(/\.(log|txt|gz)\b.*$/i, '')
  const [, before = plain, name = '', after = ''] = LOG.exec(plain) ?? []
  return { folder: folders.pop(), before, log: LOGS.find((l) => l.toLowerCase() === name.toLowerCase()) ?? '', after }
}
/** Which of Pega's logs a file is, from its name, or empty. */
export const logOf = (path: string): string => readName(path).log

/** The node a file is from: its name without that of the log. Else its folder, or the name itself, which is the same for an alert log as for the PegaRULES log beside it. */
export function nodeOf(path: string): string {
  const { folder, before, log, after } = readName(path)
  const own = before.replace(/[._-]+$/, '').replace(/\.pega[\w-]*-tomcat$/, '') // the container
  return own || folder || log.replace(/-.*/, '') + after
}

/** The kind of node, from the name Kubernetes gives a pod: `pega-web` of `pega-web-f9dfd5d5c-8zl6l`. */
export function tierOf(node: string): string {
  return /^([a-z][\w-]*?)-(?:[\da-f]{6,10}-[a-z\d]{5}|\d+)$/.exec(node)?.[1] ?? ''
}

export interface Body {
  exception: string
  /** The last "Caused by" line. */
  cause: string
  /** Pega rules in the stack, from the innermost out. */
  rules: string[]
}

const EXCEPTION = /^(?:Caused by: )?((?:[a-z][\w$]*\.)+[A-Z][\w$]*(?:Exception|Error|Throwable|Failure|Interrupt)[\w$]*)(?=[:\s]|$)/m
const CAUSE = /^Caused by: ((?:[\w$]+\.)+[\w$]+.*)$/gm
const CAUSE_LENGTH = 300

/** Reads the lines below an entry's first one. */
export function readBody(text: string): Body {
  const out: Body = { exception: '', cause: '', rules: [] }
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
