/**
 * The query language of all tools, which follows Splunk's:
 *
 *   level=ERROR user!=Ann logger IN (*Cache*, Demo) "access token" (rule=invoke OR exception=*Null*) NOT timeout
 *
 * Also understood are `level:error,warn`, `-word` and `/pattern/`, and in tools
 * that have numbers, `elapsed>0.5`. A tool gives its own names to
 * `queryLanguage`, and decides what they match. The text of a query is all
 * there is to it: a control that changes a query changes its text.
 */

/** What a tool adds to the language. `F` tells its fields apart, and `P` the places where text is looked for. */
export interface Vocabulary<F extends string, P extends string> {
  /** The field meant by a name, in any letter case. */
  fieldNamed: (name: string) => F | undefined
  /** Names for a part of the text, as in `message="a b"`. */
  places: Record<string, P>
  /** Where text without a name is looked for. */
  anywhere: P
  /** What a `*` in such text stands for, as a pattern. */
  wild: string
  /** Whether `<`, `<=`, `>` and `>=` compare. Without it they are text. */
  compares?: boolean
  /** Whether commands can follow a `|`. */
  pipes?: boolean
  /** False when something only looks like a field, and is text. */
  isField?: (field: F, sign: string, value: string) => boolean
  /** Throws a QueryError when a field can't have such a value. */
  check?: (field: FieldNode<F>) => void
  /** How a field is written in a query, when that is not as `fieldNamed` gives it. */
  written?: (field: F) => string
}

export type Order = '<' | '<=' | '>' | '>='
export interface FieldNode<F extends string> {
  type: 'field'
  field: F
  /** As typed, so with their quotes. */
  values: string[]
  /** Asks for a value other than these. */
  differs?: boolean
  /** Asks for a value on this side of the only one in `values`. */
  order?: Order
}
export type Node<F extends string, P extends string> = {
  /** Where it is in the query. */
  from: number
  to: number
  /** In brackets, which `from` and `to` include. */
  wrapped?: boolean
} & (
  | { type: 'and'; parts: Node<F, P>[] }
  | { type: 'or'; parts: Node<F, P>[] }
  | { type: 'not'; part: Node<F, P> }
  | FieldNode<F>
  | { type: 'text'; text: string; place: P }
  | { type: 'regex'; source: string; place: P }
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

/** The values after a sign: a list, or one /pattern/, which may have commas. */
function valuesIn(raw: string): string[] {
  const values = isPattern(raw) ? [raw] : splitList(raw)
  for (const v of values) if (isPattern(v)) sourceOf(v)
  return values
}

const isPattern = (raw: string) => raw[0] === '/' && regexEnd(raw, 0) === raw.length

/** The inside of a /pattern/, once it is known to work. */
function sourceOf(raw: string): string {
  const source = raw.slice(1, -1)
  try {
    new RegExp(source, 'i')
  } catch {
    throw new QueryError(`The pattern ${raw} is not valid.`)
  }
  return source
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

/** A name and its sign at the start of a word. */
const NAMED = /^([^\s:=!<>"]+)(:|!=|==?|[<>]=?)/
const KEYWORD = /^(?:AND|OR|NOT|IN)$/

/** The language with the names of one tool. */
export function queryLanguage<F extends string, P extends string>(vocabulary: Vocabulary<F, P>) {
  type Part = Node<F, P>
  const { fieldNamed, places, anywhere, wild, compares = false, pipes = false, isField = () => true, check, written = (field) => field } = vocabulary
  const placeNamed = (name: string): P | undefined => (Object.hasOwn(places, name.toLowerCase()) ? places[name.toLowerCase()] : undefined)

  const isName = (raw: string) => !KEYWORD.test(raw) && (fieldNamed(raw) !== undefined || placeNamed(raw) !== undefined)
  const STARTS = compares ? /^(?:!?=|[<>])/ : /^!?=/
  const ENDS = compares ? /(?:!?=|[<>]=?)$/ : /!?=$/

  /** Joins `level = ERROR`, which may be written with spaces. */
  function joinSpaced(tokens: Token[]): Token[] {
    const out: Token[] = []
    for (const t of tokens) {
      const last = out[out.length - 1]
      const follows = last?.type === 'word' && (t.type === 'word' || t.type === 'regex')
      if (follows && ((isName(last.raw) && STARTS.test(t.raw)) || (ENDS.test(last.raw) && isName(last.raw.replace(ENDS, ''))))) {
        out[out.length - 1] = { type: 'word', raw: last.raw + t.raw, from: last.from, to: t.to }
      } else out.push(t)
    }
    return out
  }

  function fieldNode(node: FieldNode<F>, from: number, to: number): Part {
    check?.(node)
    return { ...node, from, to }
  }

  function word({ raw, from, to }: Token): Part {
    const [head = '', name = '', sign = ''] = NAMED.exec(raw) ?? []
    const rest = raw.slice(head.length)
    const order = /[<>]/.test(sign)
    if (order && !compares) return plain(raw, anywhere, from, to)
    const field = fieldNamed(name)
    if (field && isField(field, sign, rest)) {
      const values = order ? [rest].filter(Boolean) : valuesIn(rest)
      if (values.length === 0) throw new QueryError(`Add a value after ${head}${order ? '' : ` or use ${name}=* for any`}.`)
      return fieldNode({ type: 'field', field, values, ...(sign === '!=' && { differs: true }), ...(order && { order: sign as Order }) }, from, to)
    }
    const place = order ? undefined : placeNamed(name)
    if (place && !rest) throw new QueryError(`Add the text to look for after ${head}`)
    const node = place ? plain(rest, place, from, to) : plain(raw, anywhere, from, to)
    return place && sign === '!=' ? { type: 'not', part: node, from, to } : node
  }

  /** Text to look for. A `*` outside quotes stands for any characters but spaces. */
  function plain(raw: string, place: P, from: number, to: number): Part {
    if (isPattern(raw)) return { type: 'regex', source: sourceOf(raw), place, from, to }
    const parts = raw.replace(/^\*+|\*+$/g, '').split(/("(?:\\.|[^"\\])*"|\*+)/).filter(Boolean)
    if (!parts.some((p) => p[0] === '*')) return { type: 'text', text: unquote(parts.join('')), place, from, to }
    return { type: 'regex', source: parts.map((p) => (p[0] === '*' ? wild : escape(unquote(p)))).join(''), place, from, to }
  }

  /** Reads the search part of a query. Null when it is empty. */
  function parseQuery(q: string): Part | null {
    const tokens = joinSpaced(tokenize(q))
    if (tokens[tokens.length - 1]?.type === '|') {
      if (!pipes) throw new QueryError('To search for a |, put it in quotes.')
      tokens.pop()
    }
    let at = 0
    const is = (raw: string) => tokens[at]?.type === 'word' && tokens[at].raw === raw

    function either(): Part {
      const parts = [all()]
      while (is('OR')) {
        at++
        parts.push(all())
      }
      return join('or', parts)
    }
    function all(): Part {
      const parts: Part[] = []
      while (at < tokens.length && tokens[at].type !== ')' && !is('OR')) {
        if (is('AND') && parts.length > 0) at++
        parts.push(one())
      }
      if (parts.length === 0) throw new QueryError(at > 0 && tokens[at - 1].raw === 'OR' ? 'Add something after OR.' : is('OR') ? 'Add something before OR.' : 'The brackets are empty.')
      return join('and', parts)
    }
    function one(): Part {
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
      if (t.type === 'regex') return plain(t.raw, anywhere, t.from, t.to)
      const field = is('IN') && tokens[at + 1]?.type === '(' ? fieldNamed(t.raw) : undefined
      if (!field) return word(t)
      at += 2
      const values: string[] = []
      while (tokens[at]?.type === 'word' || tokens[at]?.type === 'regex') values.push(...valuesIn(tokens[at++].raw))
      if (tokens[at]?.type !== ')') throw new QueryError(`The list after ${t.raw} IN is not closed.`)
      if (values.length === 0) throw new QueryError(`The list after ${t.raw} IN is empty.`)
      return fieldNode({ type: 'field', field, values }, t.from, tokens[at++].to)
    }
    const join = (type: 'and' | 'or', parts: Part[]): Part =>
      parts.length === 1 ? parts[0] : { type, parts, from: parts[0].from, to: parts[parts.length - 1].to }

    if (tokens.length === 0) return null
    const node = either()
    if (at < tokens.length) throw new QueryError('There is a closing bracket too many.')
    return node
  }

  /** The values that a query asks for or excludes on its own, by field. */
  function picked(q: string, field: F): { only: string[]; not: string[] } {
    const out = { only: [] as string[], not: [] as string[] }
    try {
      for (const c of clauses(parseQuery(q))) {
        if (c.type === 'field' && c.field === field && !c.order) (c.differs ? out.not : out.only).push(...c.values.map(unquote))
        else if (c.type === 'not' && c.part.type === 'field' && c.part.field === field) out.not.push(...c.part.values.map(unquote))
      }
    } catch {
      // Not a finished query, so nothing is picked.
    }
    return out
  }

  /** A query as something can be added to it: `a OR b` has to be in brackets before. One that can't be run is left out. */
  function opened(query: string): { q: string; node: Part | null; pipe: string } {
    let pipe = ''
    try {
      const [search, rest] = splitPipe(query)
      if (rest !== null) pipe = `| ${rest.trim()}`
      const node = parseQuery(search)
      return { q: node?.type === 'or' && !node.wrapped ? `(${search.trim()})` : search, node, pipe }
    } catch {
      return { q: '', node: null, pipe }
    }
  }

  const listed = (field: F, values: string[]) => (values.length === 1 ? `${written(field)}=${quote(values[0])}` : `${written(field)} IN (${values.map(quote).join(', ')})`)

  /** A query without some of the parts that must all match. */
  function without({ q, node }: { q: string; node: Part | null }, drop: (part: Part) => boolean): string {
    if (node?.type !== 'or' || node.wrapped) {
      const kept: string[] = []
      let at = 0
      for (const c of clauses(node)) {
        if (!drop(c)) continue
        kept.push(q.slice(at, c.from))
        at = c.to
      }
      kept.push(q.slice(at))
      q = kept.map((s) => s.trim()).filter(Boolean).join(' ')
    }
    // An AND may be left without one of its sides.
    return q.replace(/^AND(?:\s+|$)|(?:^|\s+)AND$/g, '').replace(/ AND AND /g, ' AND ')
  }

  /** Replaces what a query asks of a field. */
  function setField(query: string, field: F, only: string[], not: string[] = []): string {
    const open = opened(query)
    const { pipe } = open
    const q = without(open, (c) => fieldOf(c) === field)
    return [q, only.length ? listed(field, only) : '', not.length ? `NOT ${listed(field, not)}` : '', pipe].filter(Boolean).join(' ')
  }

  /** Asks for a value of a field on top of what a query asks of it already. Without values, any value will do. */
  function addField(query: string, field: F, values: string[]): string {
    const { q, pipe } = opened(query)
    return [q.trim(), values.length ? listed(field, values) : `${field}=*`, pipe].filter(Boolean).join(' ')
  }

  /** Leaves out a value of a field. All else that a query asks of the field stays as it is written, but for asking for this value alone. */
  function excludeValue(query: string, field: F, value: string): string {
    const open = opened(query)
    const isOnly = (n: Part) => n.type === 'field' && n.field === field && !n.differs && !n.order && n.values.length === 1 && isExact(n.values[0]) && unquote(n.values[0]).toLowerCase() === value.toLowerCase()
    if (clauses(open.node).some((c) => c.type === 'not' && isOnly(c.part))) return query
    return [without(open, isOnly), `NOT ${listed(field, [value])}`, open.pipe].filter(Boolean).join(' ')
  }

  /** Asks for a text as well, or leaves out what has it. */
  function addText(query: string, text: string, not = false): string {
    const { q, node, pipe } = opened(query)
    const is = (n: Part) => n.type === 'text' && n.place === anywhere && n.text.toLowerCase() === text.toLowerCase()
    if (clauses(node).some((c) => (not ? c.type === 'not' && is(c.part) : is(c)))) return query
    // Always in quotes, as a text from a file can look like a part of a query.
    return [q.trim(), `${not ? 'NOT ' : ''}"${text.replace(/["\\]/g, '\\$&')}"`, pipe].filter(Boolean).join(' ')
  }

  /** What can be highlighted in a text: the plain words and patterns that must match. */
  function highlights(q: string): Highlight[] {
    const out: Highlight[] = []
    const walk = (n: Part) => {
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

  /** The field and the start of a value at the cursor, or null. */
  function valueAt(q: string, cursor: number): { field: F; typed: string; from: number } | null {
    const before = q.slice(0, cursor)
    const value = String.raw`("[^"]*"?|[^\s",()|]*)$`
    const list = String.raw`(?:(?:"(?:\\.|[^"\\])*"|[^\s",()|]*),\s*)*`
    const m = new RegExp(String.raw`(?:^|[\s(-])([^\s:=!<>"(-][^\s:=!<>"]*)\s*(?:(?::|!=|=)\s*|\s+IN\s*\(\s*)${list}${value}`).exec(before)
    const field = m && fieldNamed(m[1])
    return field ? { field, typed: m![2].replace(/"/g, ''), from: cursor - m![2].length } : null
  }

  return { parseQuery, picked, setField, excludeValue, addField, addText, highlights, valueAt }
}

/** Splits a query at its first `|`. The second part is null without one. */
export function splitPipe(q: string): [search: string, pipe: string | null] {
  const last = tokenize(q).pop()
  return last?.type === '|' ? [q.slice(0, last.from), q.slice(last.to)] : [q, null]
}

/** The parts of a query that must all match. */
export function clauses<F extends string, P extends string>(node: Node<F, P> | null): Node<F, P>[] {
  if (!node) return []
  // What is in brackets is one part.
  return node.type === 'and' && !node.wrapped ? node.parts : [node]
}

/** The field a part is only about, whether it asks for values or excludes them. */
export function fieldOf<F extends string, P extends string>(node: Node<F, P>): F | null {
  if (node.type === 'field') return node.field
  return node.type === 'not' && node.part.type === 'field' ? node.part.field : null
}

/** A value as it has to be typed. */
export function quote(value: string): string {
  return value !== '' && !/[\s",()*\\|=]/.test(value) && !/^[/-]/.test(value) ? value : `"${value.replace(/["\\]/g, '\\$&')}"`
}

/** Whether a wanted value is one text, without a `*` or a pattern. */
export const isExact = (raw: string) => !isPattern(raw) && !raw.replace(/"(?:\\.|[^"\\])*"/g, '').includes('*')

/**
 * Whether a value passes one of the values asked for. Case does not matter; `*` stands for anything, unless quoted.
 * `short` gives another spelling of a value that passes as well.
 */
export function matcher(wanted: string[], short?: (value: string) => string): (value: string) => boolean {
  const exact = new Set<string>()
  const patterns: RegExp[] = []
  for (const raw of wanted) {
    if (isPattern(raw)) patterns.push(new RegExp(raw.slice(1, -1), 'i'))
    else if (isExact(raw)) exact.add(unquote(raw).toLowerCase())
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

export interface Highlight {
  text: string
  regex: boolean
}
/** One pattern for all that is highlighted, or null for nothing. */
export function highlighter(parts: Highlight[]): RegExp | null {
  const wanted = parts.filter((h) => h.text)
  return wanted.length === 0 ? null : new RegExp(wanted.map((h) => (h.regex ? `(?:${h.text})` : escape(h.text))).join('|'), 'gi')
}

export interface Suggestion {
  /** Shown in the list. */
  label: string
  note: string
  /** The query with the suggestion in it, and where the cursor goes. */
  query: string
  at: number
}
/** Those of some names that fit the word at the cursor, best first. A name has the sign that follows it, if any. */
export function suggestNames(q: string, cursor: number, names: [name: string, note: string][]): Suggestion[] {
  const before = q.slice(0, cursor)
  const typed = /(?:[\w@.-]|\([^()\s]*\))*$/.exec(before)![0].replace(/^-/, '')
  const start = cursor - typed.length
  if (/[:=!"/*<>]$/.test(before.slice(0, start))) return []
  const low = typed.toLowerCase()
  return names
    .filter(([name, note]) => name.toLowerCase().includes(low) || note.toLowerCase().includes(low))
    .sort(([a], [b]) => Number(b.toLowerCase().startsWith(low)) - Number(a.toLowerCase().startsWith(low)))
    .map(([name, note]) => ({ label: name, note, query: before.slice(0, start) + name + q.slice(cursor), at: start + name.length }))
}
/** A value in place of what is typed from `from` to the cursor. */
export function withValue(q: string, from: number, cursor: number, value: string): Pick<Suggestion, 'query' | 'at'> {
  const text = quote(value)
  const rest = q.slice(cursor).replace(/^"/, '')
  return { query: `${q.slice(0, from)}${text}${rest || ' '}`, at: from + text.length + (rest ? 0 : 1) }
}
