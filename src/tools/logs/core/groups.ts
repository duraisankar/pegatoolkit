import { Interner } from '#shared/core/interner.ts'
import { BLANK, type Log, valueOf } from './log.ts'

/** Entries that say the same thing apart from numbers, IDs and the like. */
export interface Group {
  /** For the query: `group:<id>`. */
  id: string
  count: number
  kind: number
  /** The message, with what differs replaced. */
  title: string
  logger: string
  exception: string
  cause: string
  /** The innermost Pega rules of the first entry's stack. */
  rules: string[]
  first: number
  last: number
  /** The latest entry. */
  row: number
  nodes: string[]
  users: number
  /** Entries over the time of all groups, in SPARK bars. */
  spark: Uint32Array
}
export const SPARK = 40
const TITLE = 400 // bytes of a message that are compared
const AT_ONCE = 5000 // messages read at a time

/** Replaces the parts of a message that change each time. */
export function template(message: string): string {
  return message
    .replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),? (?:\d\d? [A-Z][a-z]{2}|[A-Z][a-z]{2} \d\d?) (?:\d{4} )?\d\d:\d\d:\d\d(?: [A-Z]{2,4})?(?: \d{4})?/g, '<time>')
    .replace(/\b\d{4}-?\d\d-?\d\d[T ]\d\d:?\d\d:?\d\d(?:[.,]\d+)?(?: ?(?:Z|GMT|UTC)(?:\(\w+\))?)?/g, '<time>')
    .replace(/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/gi, '<id>')
    .replace(/\b(?=[\da-f]*\d)[\da-f]{12,}\b/gi, '<id>')
    .replace(/\b(?=[A-Z]*\d)[A-Z\d]{20,}\b/g, '<id>')
    .replace(/\d+(?:[.,]\d+)*/g, '#')
}

/** A short name that stays the same each time the log is opened. */
function hash(text: string): string {
  let [a, b] = [0x811c9dc5, 0x9dc5811c]
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x01000197)
  }
  return ((a >>> 0) * 2 ** 20 + ((b >>> 0) & 0xfffff)).toString(36).slice(0, 10)
}

const titles = new WeakMap<Log, Map<string, string>>()

/** Works out the group of every entry, the first time it is needed. */
export async function addGroups(log: Log) {
  if (log.columns.group) return
  const { messages, message, count } = log
  const { exception, logger } = log.columns
  const cause = log.columns.cause
  const templates = new Interner()
  const templateOf = new Uint32Array(messages.count)
  for (let from = 0; from < messages.count; from += AT_ONCE) {
    const ids = Uint32Array.from({ length: Math.min(AT_ONCE, messages.count - from) }, (_, i) => from + i)
    ;(await messages.read(ids, TITLE)).forEach((s, i) => (templateOf[from + i] = templates.string(template(s.trim()))))
  }
  const causes = new Interner()
  const causeOf = Uint32Array.from(cause.strings, (c) => causes.string(template(c)))

  const names = new Interner()
  const seen = new Map<string, number>()
  const title = new Map<string, string>()
  const key = new Uint32Array(count)
  let last = ''
  let lastId = 0
  for (let i = 0; i < count; i++) {
    const t = templateOf[message[i]]
    const c = causeOf[cause.key[i]]
    const parts = `${t} ${exception.key[i]} ${c} ${logger.key[i]}`
    if (parts !== last) {
      last = parts
      const known = seen.get(parts)
      if (known === undefined) {
        const text = [templates.strings[t], exception.strings[exception.key[i]], causes.strings[c], logger.strings[logger.key[i]]]
        const name = hash(text.join('\n'))
        title.set(name, text[0])
        seen.set(parts, (lastId = names.string(name)))
      } else lastId = known
    }
    key[i] = lastId
  }
  titles.set(log, title)
  log.columns.group = { strings: names.strings, key }
}

/** The groups that some entries are in, the largest first. */
export function groupsIn(log: Log, rows: Uint32Array, limit: number): { groups: Group[]; total: number; entries: number } {
  const { strings, key } = log.columns.group!
  const { user } = log.columns
  const count = new Uint32Array(strings.length)
  const first = new Uint32Array(strings.length)
  const last = new Uint32Array(strings.length)
  for (const row of rows) {
    const g = key[row]
    if (count[g]++ === 0) first[g] = row
    last[g] = row
  }
  const found: number[] = []
  for (let g = 0; g < count.length; g++) if (count[g]) found.push(g)
  found.sort((a, b) => count[b] - count[a] || last[b] - last[a])
  const shown = new Map(found.slice(0, limit).map((g) => [g, { nodes: new Set<number>(), users: new Set<number>(), spark: new Uint32Array(SPARK) }]))
  const from = rows.length ? log.time[rows[0]] : 0
  const length = rows.length ? Math.max(1, log.time[rows[rows.length - 1]] - from) : 1
  for (const row of rows) {
    const g = shown.get(key[row])
    if (!g) continue
    g.nodes.add(log.file[row])
    if (user.key[row] > BLANK) g.users.add(user.key[row])
    g.spark[Math.min(SPARK - 1, Math.floor(((log.time[row] - from) / length) * SPARK))]++
  }
  const text = titles.get(log)!
  const groups = [...shown].map(([g, more]): Group => {
    const row = last[g]
    const c = log.columns
    const alert = valueOf(c.alert, row)
    return {
      id: strings[g],
      count: count[g],
      kind: log.kind[row],
      title: `${alert && `${alert}: `}${text.get(strings[g])!}`,
      logger: valueOf(c.logger, row),
      exception: valueOf(c.exception, row),
      cause: valueOf(c.cause, row),
      rules: Array.from(c.rule.values![c.rule.key[row]].slice(0, 4), (r) => c.rule.strings[r]),
      first: log.time[first[g]],
      last: log.time[row],
      row,
      nodes: [...new Set([...more.nodes].map((f) => log.files[f].node))].sort(),
      users: more.users.size,
      spark: more.spark,
    }
  })
  return { groups, total: found.length, entries: rows.length }
}
