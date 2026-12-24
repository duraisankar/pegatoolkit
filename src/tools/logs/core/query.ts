/**
 * The query language follows Splunk's:
 *
 *   level=ERROR user!=Ann logger IN (*Cache*, Demo) "access token" (rule=invoke OR exception=*Null*) NOT timeout
 *   | stats count by node
 *
 * This file reads the part before the first `|`, and pipe.ts the rest. Also
 * understood are `level:error,warn`, `-word` and `/pattern/`. The text of a
 * query is all there is to it: facets change a query by changing its text.
 */
import { FIELD, type FieldId, FIELDS, fieldNamed } from './fields.ts'

/** Where plain text is looked for: everywhere, or in one part of the entry. */
export type Place = 'any' | 'message' | 'stack'

export type Node = {
  /** Where it is in the query. */
  from: number
  to: number
  /** In brackets, which `from` and `to` include. */
  wrapped?: boolean
} & (
  | { type: 'and'; parts: Node[] }
  | { type: 'or'; parts: Node[] }
  | { type: 'not'; part: Node }
  /** `differs` asks for entries that have the field, with another value. */
  | { type: 'field'; field: FieldId; values: string[]; differs?: boolean }
  | { type: 'text'; text: string; place: Place }
  | { type: 'regex'; source: string; place: Place }
)

export class QueryError extends Error {
  override name = 'QueryError'
}

interface Token {
  /** A word may be quoted in places; `raw` keeps the quotes. */
  type: 'word' | '(' | ')' | 'not' | 'regex' | '|'
  raw: string
  from: number
  to: number
}

/** The parts of a search, up to and including the first `|`. */
function tokenize(q: string): Token[] {
  const out: Token[] = []
  const push = (type: Token['type'], from: number, to: number) => out.push({ type, raw: q.slice(from, to), from, to })
  for (let i = 0; i < q.length; ) {
    const c = q[i]
    if (/\s/.test(c)) i++
    else if (c === '|') return [...out, { type: '|', raw: c, from: i, to: i + 1 }]
    else if (c === '(' || c === ')') push(c, i, ++i)
    else if (c === '-' && /[^\s)]/.test(q[i + 1] ?? ' ')) push('not', i, ++i)
    else if (c === '/' && regexEnd(q, i) > 0) push('regex', i, (i = regexEnd(q, i)))
    else {
      const from = i
      let deep = 0 // brackets inside a word, as in a method call
      while (i < q.length && !/[\s|]/.test(q[i])) {
        if (q[i] === '"') {
          const end = quoteEnd(q, i)
          if (end < 0) throw new QueryError('A quote is not closed.')
          i = end
          continue
        }
        if (q[i] === '/' && /[:=]/.test(q[i - 1]) && regexEnd(q, i) > 0) {
          i = regexEnd(q, i)
          continue
        }
        if (q[i] === '(' && q.slice(from, i) === 'IN') break
        if (q[i] === '(') deep++
        if (q[i] === ')' && deep-- === 0) break
        i++
      }
      push('word', from, i)
    }
  }
  return out
}

/** The end of a quoted text, after its last quote. A backslash keeps a quote inside. */
function quoteEnd(q: string, from: number): number {
  for (let i = from + 1; i < q.length; i++) {
    if (q[i] === '\\') i++
    else if (q[i] === '"') return i + 1
  }
  return -1
}
/** The end of a /pattern/, which a space or the end has to follow. A path such as /prweb/app is not one. */
function regexEnd(q: string, from: number): number {
  for (let i = from + 1; i < q.length; i++) {
    if (q[i] === '\\') i++
    else if (q[i] === '/') return i > from + 1 && /^(?:[\s)|]|$)/.test(q.slice(i + 1, i + 2)) ? i + 1 : -1
  }
  return -1
}

export const unquote = (s: string) => s.replace(/"((?:\\.|[^"\\])*)"/g, (_, inner: string) => inner.replace(/\\(["\\])/g, '$1'))

/** Splits a list at its commas, but not inside quotes. */
function splitList(raw: string): string[] {
  const out: string[] = []
  let from = 0
  for (let i = 0; i <= raw.length; i++) {
    if (raw[i] === '"') i = quoteEnd(raw, i) - 1
    else if (i === raw.length || raw[i] === ',') {
      if (i > from) out.push(raw.slice(from, i))
      from = i + 1
    }
  }
  return out
}

function regex(raw: string, place: Place, from: number, to: number): Node {
  const source = raw.slice(1, -1)
  try {
    new RegExp(source, 'i')
  } catch {
    throw new QueryError(`The pattern ${raw} is not valid.`)
  }
  return { type: 'regex', source, place, from, to }
}

const PLACES: Record<string, Place> = { message: 'message', msg: 'message', stack: 'stack', trace: 'stack', _raw: 'any' }

const named = (name: string) => fieldNamed(name) !== undefined || PLACES[name.toLowerCase()] !== undefined

/** Joins `level = ERROR`, which may be written with spaces. */
function joinSpaced(tokens: Token[]): Token[] {
  const out: Token[] = []
  for (const t of tokens) {
    const last = out[out.length - 1]
    const follows = last?.type === 'word' && t.type === 'word'
    if (follows && ((named(last.raw) && /^!?=/.test(t.raw)) || (/^[A-Za-z_]+!?=$/.test(last.raw) && named(last.raw.replace(/!?=$/, ''))))) {
      out[out.length - 1] = { type: 'word', raw: last.raw + t.raw, from: last.from, to: t.to }
    } else out.push(t)
  }
  return out
}

function word({ raw, from, to }: Token): Node {
  const [head = '', name = '', sign = ''] = /^([A-Za-z_]+)(:|!=|==?)/.exec(raw) ?? []
  const rest = raw.slice(head.length)
  const field = fieldNamed(name)
  if (field) {
    const values = splitList(rest)
    if (values.length === 0) throw new QueryError(`Add a value after ${head} or use ${name}=* for any.`)
    return { type: 'field', field, values, from, to, ...(sign === '!=' && { differs: true }) }
  }
  const place = PLACES[name.toLowerCase()]
  if (place && !rest) throw new QueryError(`Add the text to look for after ${head}`)
  const node = place ? plain(rest, place, from, to) : plain(raw, 'any', from, to)
  return place && sign === '!=' ? { type: 'not', part: node, from, to } : node
}

/** Text to look for. A `*` outside quotes stands for any characters but spaces. */
function plain(raw: string, place: Place, from: number, to: number): Node {
  if (raw[0] === '/' && regexEnd(raw, 0) === raw.length) return regex(raw, place, from, to)
  const parts = raw.replace(/^\*+|\*+$/g, '').split(/("(?:\\.|[^"\\])*"|\*+)/).filter(Boolean)
  if (!parts.some((p) => p[0] === '*')) return { type: 'text', text: unquote(parts.join('')), place, from, to }
  return { type: 'regex', source: parts.map((p) => (p[0] === '*' ? '\\S*' : escape(unquote(p)))).join(''), place, from, to }
}

/** Splits a query at its first `|`. The second part is null without one. */
export function splitPipe(q: string): [search: string, pipe: string | null] {
  const last = tokenize(q).pop()
  return last?.type === '|' ? [q.slice(0, last.from), q.slice(last.to)] : [q, null]
}

/** Reads the search part of a query. Null when it is empty. */
export function parseQuery(q: string): Node | null {
  const tokens = joinSpaced(tokenize(q))
  if (tokens[tokens.length - 1]?.type === '|') tokens.pop()
  let at = 0
  const is = (raw: string) => tokens[at]?.type === 'word' && tokens[at].raw === raw

  function either(): Node {
    const parts = [all()]
    while (is('OR')) {
      at++
      parts.push(all())
    }
    return join('or', parts)
  }
  function all(): Node {
    const parts: Node[] = []
    while (at < tokens.length && tokens[at].type !== ')' && !is('OR')) {
      if (is('AND') && parts.length > 0) at++
      parts.push(one())
    }
    if (parts.length === 0) throw new QueryError(at > 0 && tokens[at - 1].raw === 'OR' ? 'Add something after OR.' : is('OR') ? 'Add something before OR.' : 'The brackets are empty.')
    return join('and', parts)
  }
  function one(): Node {
    const t = tokens[at++]
    if (!t || (t.type === 'word' && (t.raw === 'OR' || t.raw === 'AND')) || t.type === ')') throw new QueryError(`Add something after ${tokens[at - 2]?.raw ?? 'the start'}.`)
    if (t.type === 'not' || (t.type === 'word' && t.raw === 'NOT')) {
      const part = one()
      return { type: 'not', part, from: t.from, to: part.to }
    }
    if (t.type === '(') {
      const inner = either()
      if (tokens[at]?.type !== ')') throw new QueryError('A bracket is not closed.')
      return { ...inner, from: t.from, to: tokens[at++].to, wrapped: true }
    }
    if (t.type === 'regex') return regex(t.raw, 'any', t.from, t.to)
    const field = is('IN') && tokens[at + 1]?.type === '(' ? fieldNamed(t.raw) : undefined
    if (!field) return word(t)
    at += 2
    const values: string[] = []
    while (tokens[at]?.type === 'word') values.push(...splitList(tokens[at++].raw))
    if (tokens[at]?.type !== ')') throw new QueryError(`The list after ${t.raw} IN is not closed.`)
    if (values.length === 0) throw new QueryError(`The list after ${t.raw} IN is empty.`)
    return { type: 'field', field, values, from: t.from, to: tokens[at++].to }
  }
  const join = (type: 'and' | 'or', parts: Node[]): Node =>
    parts.length === 1 ? parts[0] : { type, parts, from: parts[0].from, to: parts[parts.length - 1].to }

  if (tokens.length === 0) return null
  const node = either()
  if (at < tokens.length) throw new QueryError('There is a closing bracket too many.')
  return node
}

/** The parts of a query that must all match. */
export function clauses(node: Node | null): Node[] {
  if (!node) return []
  // What is in brackets is one part.
  return node.type === 'and' && !node.wrapped ? node.parts : [node]
}

/** The field a part is only about, whether it asks for values or excludes them. */
export function fieldOf(node: Node): FieldId | null {
  if (node.type === 'field') return node.field
  return node.type === 'not' && node.part.type === 'field' ? node.part.field : null
}

/** A value as it has to be typed. */
export function quote(value: string): string {
  return value !== '' && !/[\s",()*\\|=]/.test(value) && !value.startsWith('/') ? value : `"${value.replace(/["\\]/g, '\\$&')}"`
}

/** Whether a value passes one of the values asked for. Case does not matter; `*` stands for anything, unless quoted. */
export function matcher(field: FieldId, wanted: string[]): (value: string) => boolean {
  const { short } = FIELD[field]
  const exact = new Set<string>()
  const patterns: RegExp[] = []
  for (const raw of wanted) {
    if (!/\*/.test(raw.replace(/"(?:\\.|[^"\\])*"/g, ''))) exact.add(unquote(raw).toLowerCase())
    else {
      const parts = raw.split(/("(?:\\.|[^"\\])*")/).map((p) => (p.startsWith('"') ? escape(unquote(p)) : p.split('*').map(escape).join('.*')))
      patterns.push(new RegExp(`^${parts.join('')}$`, 'is'))
    }
  }
  const passes = (v: string) => exact.has(v.toLowerCase()) || patterns.some((p) => p.test(v))
  return (v) => {
    if (v === '') return exact.has('') // `*` means any value, so not a blank one
    return passes(v) || (short !== undefined && passes(short(v)))
  }
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

// Changing a query from the facets.

/** The values that a query asks for or excludes on its own, by field. */
export function picked(q: string, field: FieldId): { only: string[]; not: string[] } {
  const out = { only: [] as string[], not: [] as string[] }
  try {
    for (const c of clauses(parseQuery(q))) {
      if (c.type === 'field' && c.field === field) (c.differs ? out.not : out.only).push(...c.values.map(unquote))
      else if (c.type === 'not' && c.part.type === 'field' && c.part.field === field) out.not.push(...c.part.values.map(unquote))
    }
  } catch {
    // Not a finished query, so nothing is picked.
  }
  return out
}

/** Replaces what a query asks of a field. */
export function setField(query: string, field: FieldId, only: string[], not: string[] = []): string {
  let q = ''
  let pipe = ''
  try {
    const [search, rest] = splitPipe(query)
    q = search
    if (rest !== null) pipe = `| ${rest.trim()}`
    const node = parseQuery(q)
    // `a OR b` has to be in brackets before anything is added to it.
    if (node?.type === 'or' && !node.wrapped) q = `(${q.trim()})`
    else {
      const kept: string[] = []
      let at = 0
      for (const c of clauses(node)) {
        if (fieldOf(c) !== field) continue
        kept.push(q.slice(at, c.from))
        at = c.to
      }
      kept.push(q.slice(at))
      q = kept.map((s) => s.trim()).filter(Boolean).join(' ')
    }
  } catch {
    q = '' // it could not be run either
  }
  // An AND may be left without one of its sides.
  q = q.replace(/^AND(?:\s+|$)|(?:^|\s+)AND$/g, '').replace(/ AND AND /g, ' AND ')
  const list = (values: string[]) => (values.length === 1 ? `${field}=${quote(values[0])}` : `${field} IN (${values.map(quote).join(', ')})`)
  return [q, only.length ? list(only) : '', not.length ? `NOT ${list(not)}` : '', pipe].filter(Boolean).join(' ')
}

/** What can be highlighted in a text: the plain words and patterns that must match. */
export function highlights(q: string): { text: string; regex: boolean }[] {
  const out: { text: string; regex: boolean }[] = []
  const walk = (n: Node) => {
    if (n.type === 'and' || n.type === 'or') n.parts.forEach(walk)
    else if (n.type === 'text') out.push({ text: n.text, regex: false })
    else if (n.type === 'regex') out.push({ text: n.source, regex: true })
  }
  try {
    const node = parseQuery(q)
    if (node) walk(node)
  } catch {
    // Nothing to highlight while a query is being typed.
  }
  return out
}

export interface Suggestion {
  /** Shown in the list. */
  label: string
  note: string
  /** The query with the suggestion in it, and where the cursor goes. */
  query: string
  at: number
}
/** Field names that fit the word at the cursor. */
export function suggestFields(q: string, cursor: number, piped: boolean): Suggestion[] {
  const before = q.slice(0, cursor)
  const typed = /[\w-]*$/.exec(before)![0].replace(/^-/, '')
  const start = cursor - typed.length
  if (/[:=!"/.*]$/.test(before.slice(0, start))) return []
  const low = typed.toLowerCase()
  const names: [string, string][] = [
    ...FIELDS.filter((f) => f.id !== 'group').map((f): [string, string] => [f.id, f.label]),
    ['message', 'First line of the entry'],
    ['stack', 'Lines below it, such as a stack trace'],
  ]
  const sign = piped ? '' : '='
  return names
    .filter(([id, label]) => id.toLowerCase().includes(low) || label.toLowerCase().includes(low))
    .sort(([a], [b]) => Number(b.toLowerCase().startsWith(low)) - Number(a.toLowerCase().startsWith(low)))
    .map(([id, label]) => ({ label: id + sign, note: label, query: before.slice(0, start) + id + sign + q.slice(cursor), at: start + id.length + sign.length }))
}
/** The field and the start of a value at the cursor, or null. */
export function valueAt(q: string, cursor: number): { field: FieldId; typed: string; from: number } | null {
  const before = q.slice(0, cursor)
  const value = String.raw`("[^"]*"?|[^\s",()|]*)$`
  const list = String.raw`(?:(?:"(?:\\.|[^"\\])*"|[^\s",()|]*),\s*)*`
  const m = new RegExp(String.raw`(?:^|[\s(-])([A-Za-z]+)\s*(?:(?::|!=|=)\s*|\s+IN\s*\(\s*)${list}${value}`).exec(before)
  const field = m && fieldNamed(m[1])
  return field ? { field, typed: m![2].replace(/"/g, ''), from: cursor - m![2].length } : null
}
