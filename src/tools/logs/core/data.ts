/**
 * Entries that hold values instead of a text: alerts, and the events in the
 * security and data flow logs. Their message becomes a text to read. The values
 * go below it as they are in the file, and `readData` names them for people.
 */
import type { LogWriter } from './writer.ts'
import { readStamp } from './zone.ts'

const STAR = 42
const decoder = new TextDecoder()

// Alerts: one line of values with a star between them, and the text of the alert last.

/**
 * The names Pega documents for the values of an alert, in order. The first
 * three are the time, the version and the ID, which the entry has already.
 */
const ALERT = ['', '', '', 'KPI value', 'KPI threshold', 'Server ID', 'Tenant name', 'Tenant hash', 'Requestor ID', 'User ID', 'Work pool', 'Application', 'Encoded ruleset', 'Checkout enabled', 'Interaction number', 'Correlation ID', 'Sequence', 'Thread', 'Pega thread', 'Logger', 'Stack', 'Last input', 'First activity', 'Last step', 'Reserved', 'Reserved', 'Reserved', 'Reserved', 'Trace list', 'PAL data', 'Primary page class', 'Primary page name', 'Step page class', 'Step page name', 'Pega stack', 'Parameter page'] // prettier-ignore
const TEXT = ALERT.length
const [ID, KPI, STACK, ACTIVITY] = [2, 3, 20, 22]
/** What the start of the line may lack, by its place in the alert. */
const ALSO = [['requestor', 8], ['user', 9], ['app', 11], ['thread', 17], ['pegaThread', 18], ['logger', 19]] as const // prettier-ignore
const NONE = /^(?:NA|null|\?|System)?$/

const digit = (b: number) => b >= 48 && b <= 57

/** Whether an alert goes on after the time at its start, as in ` GMT*8*PEGA0005*`. */
export function isAlert(b: Uint8Array, afterTime: number): boolean {
  const star = b.subarray(afterTime, afterTime + 12).indexOf(STAR) + afterTime
  return star > afterTime && digit(b[star + 1]) && (b[star + 2] === STAR || b[star + 3] === STAR)
}

/** Reads an alert, which starts with its time. `bare` when nothing is before it in the line. */
export function writeAlert(b: Uint8Array, from: number, end: number, out: LogWriter, bare = false) {
  const at = [from] // where each value starts
  for (let i = from; i < end && at.length <= TEXT; i++) if (b[i] === STAR) at.push(i + 1)
  const to = (n: number) => at[n + 1] - 1
  if (bare) out.put('level', 'ALERT')
  if (at.length > KPI + 1) {
    out.set('alert', at[ID], to(ID))
    out.set('kpi', at[KPI], to(KPI))
  }
  // An alert of another version stays as it is.
  if (at.length <= TEXT) return out.message(from, end)

  const known = (n: number) => to(n) - at[n] > 6 || !NONE.test(decoder.decode(b.subarray(at[n], to(n))))
  for (const [id, n] of ALSO) if (!out.has(id) && known(n)) out.set(id, at[n], to(n))
  if (known(ACTIVITY)) out.set('activity', at[ACTIVITY], to(ACTIVITY))
  if (bare && known(STACK)) out.context(at[STACK], to(STACK))

  const start = at[TEXT]
  if (b[end - 1] === STAR && end > start) end--
  if (!hasBreaks(b, start, end)) {
    out.message(start, end)
    return out.data(from, start - 1)
  }
  const text = decoder.decode(b.subarray(start, end)).replaceAll('<CR>', '\n')
  // Without a hash it stays as it is: the hash tells a search that the names of these parts are in the file.
  const exception = /^\[MSG\]\[([^]*?)\]\[STACK\]\[([^]*?)\]\[EXCEPTION-HASH\]\[(\w+)\]$/.exec(text)
  if (exception) out.put('hash', exception[3])
  out.say(exception ? exception[1] : text)
  out.data(from, start - 1, exception?.[2].trimEnd())
}
/** What is left out of an alert's text when it is taken apart, by the hash in it. */
export const partsOf = (hash: string) => ['[MSG][', '][STACK][', `][EXCEPTION-HASH][${hash}]`]
/** Whether an alert's text has line breaks, which Pega writes as `<CR>`. */
function hasBreaks(b: Uint8Array, from: number, to: number): boolean {
  for (let i = b.indexOf(60, from); i >= 0 && i + 3 < to; i = b.indexOf(60, i + 1)) if (b[i + 1] === 67 && b[i + 2] === 82 && b[i + 3] === 62) return true
  return false
}

// Events: JSON on one line.

type Values = Record<string, unknown>
export interface Event {
  /** When it happened, or NaN when it does not say so in a way that is known. */
  time: number
  text: string
  fields: Partial<Record<'event' | 'outcome' | 'run' | 'user' | 'app', string>>
  ip: string
}

const LONGEST = 1 << 16
/** Values that say nothing in a line of text, or that are in another field. */
const UNSAID = new Set(['appName', 'eventCategory', 'eventType', 'id', 'ipAddress', 'message', 'nodeID', 'operatorID', 'outcome', 'refresh_token', 'requestorIdentity', 'tenantID', 'timeStamp', 'type', 'senderNodeId', 'timestamp', 'messageId', 'runId', 'threadName', 'event', 'partitions', 'partitionIds', 'originator', 'reason', 'newStatus', 'oldStatus', 'previousStatus']) // prettier-ignore

const textOf = (v: unknown): string => (v === null || v === undefined ? '' : Array.isArray(v) ? v.map(textOf).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v))

/** Reads an event of the security or data flow log. Null for any other text. */
export function readEvent(b: Uint8Array, from: number, end: number): Event | null {
  if (b[from] !== 123 || b[end - 1] !== 125 || end - from > LONGEST) return null
  let v: Values
  try {
    v = JSON.parse(decoder.decode(b.subarray(from, end)))
  } catch {
    return null
  }
  const own = (k: string) => textOf(v[k])
  const rest = Object.keys(v).filter((k) => !UNSAID.has(k) && !(k.endsWith('ID') && (k.slice(0, -2) in v || `${k.slice(0, -2)}Name` in v)) && own(k))
  const said = [own('message'), own('reason'), ...rest.map((k) => `${k}=${own(k)}`)]
  const join = (...parts: string[]) => parts.filter(Boolean).join(', ')
  if (typeof v.eventType === 'string') {
    const [event, outcome] = [v.eventType, own('outcome')]
    return { time: timeOf(own('timeStamp')), text: join(outcome ? `${event}: ${outcome}` : event, ...said), fields: { event, outcome, user: own('operatorID'), app: own('appName') }, ip: own('ipAddress') }
  }
  if (typeof v.type === 'string' && typeof v.runId === 'string') {
    const event = v.type.replace(/^\./, '').replace(/Message$/, '')
    const words = event.replace(/(?<=[a-z])[A-Z]/g, (c) => ` ${c.toLowerCase()}`)
    const [before, after] = [own('oldStatus') || own('previousStatus'), own('newStatus')]
    const change = before && after ? `${before} → ${after}` : after
    return { time: typeof v.timestamp === 'number' ? v.timestamp : NaN, text: `${v.runId}: ${join(change ? `${words} ${change}` : words, own('event'), ...said)}`, fields: { event, run: v.runId }, ip: '' }
  }
  return null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The time of a security event, such as `Mon 2026 Jan 05, 09:00:00:123`, or 2026-01-05T09:00:00.123Z. */
function timeOf(stamp: string): number {
  const m = /(\d{4}) ([A-Z][a-z]{2}) (\d\d?), (\d\d):(\d\d):(\d\d):(\d{3})$/.exec(stamp)
  const month = m ? MONTHS.indexOf(m[2]) : -1
  return m && month >= 0 ? Date.UTC(+m[1], month, +m[3], +m[4], +m[5], +m[6], +m[7]) : readStamp(stamp)
}

export function writeEvent({ text, fields, ip }: Event, from: number, end: number, out: LogWriter) {
  for (const id of ['event', 'outcome', 'run', 'user', 'app'] as const) if (fields[id] && !out.has(id)) out.put(id, fields[id])
  if (ip && !out.has('ip')) out.put('ip', ip)
  out.say(text)
  out.data(from, end)
}

export type Named = [name: string, value: string]
/** The values below the message of an alert or event, with their names, and the lines after them. */
export function readData(body: string): { data: Named[]; body: string } {
  const cut = body.indexOf('\n')
  const line = cut < 0 ? body : body.slice(0, cut)
  const rest = cut < 0 ? '' : body.slice(cut + 1)
  if (line.startsWith('{')) return { data: Object.entries(JSON.parse(line) as Values).map(([k, v]): Named => [k, textOf(v)]).filter(([, v]) => v), body: rest } // prettier-ignore
  const values = line.split('*')
  if (values.length !== TEXT) return { data: [], body }
  const data = values.map((v, n): Named => [ALERT[n], v.replaceAll('<CR>', '\n')])
  return { data: data.filter(([name, v]) => name && !/^(?:NA|null|\?|-1)?$/.test(v) && !(name === 'Reserved' && /^(?:0|false|\[\];)$/.test(v))), body: rest }
}

