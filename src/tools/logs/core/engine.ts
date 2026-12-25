/** Answers questions about an open log. It runs in a worker, so it may keep what it works out. */
import { FIELDS, type FieldId, fieldNamed, KINDS } from './fields.ts'
import { addGroups, type Group, groupsIn } from './groups.ts'
import { type Column, type Log, valueOf } from './log.ts'
import { parsePipe, runPipe, type Source, type Table } from './pipe.ts'
import { clauses, fieldOf, matcher, type Node, parseQuery, splitPipe } from './query.ts'
import { TextSearch, ValueSearch } from './texts.ts'

/** From one time up to and including another, ms. */
export type Range = readonly [from: number, to: number]

export interface Request {
  query: string
  /** Null for all time. */
  range: Range | null
  /** The facets that are open, with a text to find a value by. */
  facets: { field: FieldId; find: string; limit: number }[]
  /** Bars in the histogram, about. */
  bars: number
  /** How far the clock that is shown is ahead of the log's, ms. Bars start on its whole hours and days. */
  ahead?: number
}
export interface FacetValue {
  value: string
  count: number
}
export interface Facet {
  field: FieldId
  values: FacetValue[]
  /** How many different values there are, shown or not. */
  total: number
}
export interface Histogram {
  from: number
  /** Length of a bar, ms. */
  step: number
  /** Entries by bar and kind: bar * KINDS.length + kind. */
  counts: Uint32Array
}
export interface Result {
  count: number
  histogram: Histogram
  facets: Facet[]
  /** Time the first and last matching entry were logged. */
  extent: Range | null
  /** What the commands after a `|` made, or null when the entries are the result. */
  table: Table | null
}

/** An entry as the list shows it. */
export interface Row {
  row: number
  time: number
  kind: number
  /** The start of the message. */
  message: string
  /** Lines below the first one. */
  below: number
  fields: Record<string, string>
}
export interface Details extends Omit<Row, 'below'> {
  body: string
  file: string
  line: number
}

/** Bytes of a message in the list: when cut to fit, and in full, where a huge one would only slow the list down. */
const MESSAGE = 600
const FULL_MESSAGE = 10_000
/** Bar lengths that read well, in seconds. */
const STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 604800]
/** Fields that plain words look in. The exception and what follows from it are in the stack trace already. */
const SEARCHED = FIELDS.map((f) => f.id).filter((f) => !['group', 'exception', 'cause'].includes(f))
const stepFor = (length: number, bars: number) => 1000 * (STEPS.find((s) => length / 1000 / s <= bars) ?? STEPS[STEPS.length - 1])
const KEPT = 40 // marks of query parts kept for the next query

export class Engine {
  log: Log
  #messages: TextSearch
  #bodies: TextSearch
  #values = new Map<FieldId, ValueSearch>()
  #marks = new Map<string, Uint8Array>()
  /** The entries of the last search, in time order. */
  matched: Uint32Array = new Uint32Array(0)

  constructor(log: Log) {
    this.log = log
    this.#messages = new TextSearch(log.messages)
    this.#bodies = new TextSearch(log.bodies)
  }

  /** Does some of the work a text search needs. False when there is none left. */
  prepare = () => {
    if (this.#messages.prepare() || this.#bodies.prepare()) return true
    const next = SEARCHED.find((f) => !this.#values.has(f))
    if (next) this.#valuesOf(next)
    return next !== undefined
  }

  column(field: FieldId): Column {
    if (field === 'group') addGroups(this.log)
    return this.log.columns[field]!
  }

  /** The entries in a stretch of time: from (inclusive) and to (exclusive). */
  between(range: Range | null): [number, number] {
    const { time, count } = this.log
    if (!range) return [0, count]
    const first = (ms: number) => {
      let [a, b] = [0, count]
      while (a < b) {
        const mid = (a + b) >> 1
        if (time[mid] < ms) a = mid + 1
        else b = mid
      }
      return a
    }
    return [first(range[0]), first(range[1] + 0.5)]
  }

  search(q: Request): Result {
    const parts = clauses(parseQuery(q.query))
    const marks = parts.map((p) => this.#mark(p))
    const [lo, hi] = this.between(q.range)
    const pipe = splitPipe(q.query)[1]
    const stages = pipe === null ? [] : parsePipe(pipe)
    const { entries: matched, table } = runPipe(stages, this.#all(marks, lo, hi), { ...this.#source, time: this.log.time, ahead: q.ahead ?? 0 })
    this.matched = matched
    const { time } = this.log
    return {
      count: matched.length,
      histogram: this.histogram(matched, q.range ?? [time[0], time[time.length - 1]], q.bars, q.ahead),
      facets: q.facets.map((f) => {
        // A facet counts what its other values would add, so it leaves out its own part of the query.
        const others = marks.filter((_, i) => fieldOf(parts[i]) !== f.field)
        return this.facet(f.field, others.length === marks.length ? matched : this.#all(others, lo, hi), f.find, f.limit)
      }),
      extent: matched.length ? [time[matched[0]], time[matched[matched.length - 1]]] : null,
      table,
    }
  }

  /** What the commands after a `|` can ask. */
  #source: Omit<Source, 'time' | 'ahead'> = {
    column: (name) => this.#named(name),
    mark: (query) => {
      const node = parseQuery(query)
      return node ? this.#mark(node) : new Uint8Array(this.log.count).fill(1)
    },
    span: (from, to) => stepFor(to - from, 100),
  }
  #whole = new Map<string, Column>()
  /** A field by any of its names, or the text itself. */
  #named(name: string): Column | null {
    const field = fieldNamed(name)
    if (field) return this.column(field)
    const { messages, bodies, message, body } = this.log
    const id = name.toLowerCase()
    if (id !== 'message' && id !== 'stack') return null
    let c = this.#whole.get(id)
    if (!c) {
      const [texts, key] = id === 'message' ? [messages, message] : [bodies, body]
      // Text 0 is the empty one, which is value 1 here.
      const strings = ['', '', ...Array.from({ length: texts.count - 1 }, (_, i) => texts.get(i + 1).trim())]
      this.#whole.set(id, (c = { strings, key: key.map((t) => t + 1) }))
    }
    return c
  }

  histogram(rows: Uint32Array, [from, to]: Range, bars: number, ahead = 0): Histogram {
    const step = stepFor(to - from, bars)
    const start = Math.floor((from + ahead) / step) * step - ahead
    const counts = new Uint32Array((Math.floor((to - start) / step) + 1) * KINDS.length)
    const { time, kind } = this.log
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      counts[Math.floor((time[row] - start) / step) * KINDS.length + kind[row]]++
    }
    return { from: start, step, counts }
  }

  /** The most common values of a field, and how many entries have each. */
  facet(field: FieldId, rows: Uint32Array, find: string, limit: number): Facet {
    const { strings, key, value, values } = this.column(field)
    let counts = new Uint32Array(value?.length ?? values?.length ?? strings.length)
    for (let i = 0; i < rows.length; i++) counts[key[rows[i]]]++
    if (value || values) {
      const byKey = counts
      counts = new Uint32Array(strings.length)
      for (let k = 0; k < byKey.length; k++) {
        if (byKey[k] === 0) continue
        if (value) counts[value[k]] += byKey[k]
        else for (const v of values![k]) counts[v] += byKey[k]
      }
    }
    const q = find.toLowerCase()
    const found: FacetValue[] = []
    // The first two are blank.
    for (let v = 2; v < counts.length; v++) {
      if (counts[v] > 0 && (!q || strings[v].toLowerCase().includes(q))) found.push({ value: strings[v], count: counts[v] })
    }
    found.sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : 1))
    return { field, values: found.slice(0, limit), total: found.length }
  }

  /** The entries at some places in the last search, for the list. */
  rows(places: number[], fields: FieldId[], full = false): Row[] {
    const { log } = this
    const limit = full ? FULL_MESSAGE : MESSAGE
    const columns = fields.map((f) => [f, this.column(f)] as const)
    return places.filter((p) => p >= 0 && p < this.matched.length).map((p) => {
      const row = this.matched[p]
      return {
        row,
        time: log.time[row],
        kind: log.kind[row],
        message: this.#title(row, limit),
        below: this.#lines(log.body[row]),
        fields: Object.fromEntries(columns.map(([f, c]) => [f, valueOf(c, row)])),
      }
    }) // prettier-ignore
  }
  /** The message, or when it says nothing, the first line below that does. */
  #title(row: number, limit: number): string {
    const { log } = this
    const message = log.messages.get(log.message[row], limit).trim()
    if (message && !/^\S*:$/.test(message)) return log.messages.bytes(log.message[row]).length > limit ? `${message}…` : message
    const below = log.bodies.get(log.body[row], limit).split('\n').map((l) => l.trim()).filter(Boolean)
    // The status that Pega logs every few minutes says something on each line.
    const more = below.some((l) => l.startsWith('Total memory:')) ? below.join(', ') : (below[0] ?? '')
    return `${message} ${more}`.trim()
  }
  #lineCounts = new Map<number, number>()
  #lines(body: number): number {
    if (body === 0) return 0
    let n = this.#lineCounts.get(body)
    if (n === undefined) {
      n = 1
      for (const b of this.log.bodies.bytes(body)) if (b === 10) n++
      this.#lineCounts.set(body, n)
    }
    return n
  }

  details(row: number): Details {
    const { log } = this
    return {
      row,
      time: log.time[row],
      kind: log.kind[row],
      message: log.messages.get(log.message[row]),
      body: log.bodies.get(log.body[row]).replace(/\r/g, ''),
      file: log.files[log.file[row]].name,
      line: log.line[row],
      fields: Object.fromEntries(FIELDS.map((f) => [f.id, valueOf(this.column(f.id), row)])),
    }
  }

  /** The place of an entry in the last search, or of the first one after it. */
  placeOf(row: number): number {
    let [a, b] = [0, this.matched.length]
    while (a < b) {
      const mid = (a + b) >> 1
      if (this.matched[mid] < row) a = mid + 1
      else b = mid
    }
    return a
  }
  /** The next error from a place in the last search, or -1. */
  nextError(place: number, step: 1 | -1): number {
    for (let p = place + step; p >= 0 && p < this.matched.length; p += step) if (this.log.kind[this.matched[p]] === 0) return p
    return -1
  }

  groups(errorsOnly: boolean, limit: number): { groups: Group[]; total: number; entries: number } {
    this.column('group')
    return groupsIn(this.log, errorsOnly ? this.matched.filter((r) => this.log.kind[r] === 0) : this.matched, limit)
  }

  // Which entries a query matches.

  #all(marks: Uint8Array[], lo: number, hi: number): Uint32Array {
    const out = new Uint32Array(hi - lo)
    let n = 0
    if (marks.length === 0) for (let i = lo; i < hi; i++) out[n++] = i
    else if (marks.length === 1) {
      const [m] = marks
      for (let i = lo; i < hi; i++) if (m[i]) out[n++] = i
    } else {
      const all = marks[0].slice()
      for (const m of marks.slice(1)) for (let i = lo; i < hi; i++) all[i] &= m[i]
      for (let i = lo; i < hi; i++) if (all[i]) out[n++] = i
    }
    return out.subarray(0, n)
  }

  /** Marks the entries that match a part, from memory when it was asked before. */
  #mark(node: Node): Uint8Array {
    const id = keyOf(node)
    let marks = this.#marks.get(id)
    if (marks) this.#marks.delete(id) // to put it back as the newest
    else marks = this.#work(node)
    this.#marks.set(id, marks)
    if (this.#marks.size > KEPT) this.#marks.delete(this.#marks.keys().next().value!)
    return marks
  }

  #work(node: Node): Uint8Array {
    const { count, message, body } = this.log
    const out = new Uint8Array(count)
    if (node.type === 'and' || node.type === 'or') {
      const all = node.type === 'and'
      if (all) out.fill(1)
      for (const m of node.parts.map((p) => this.#mark(p))) {
        if (all) for (let i = 0; i < count; i++) out[i] &= m[i]
        else for (let i = 0; i < count; i++) out[i] |= m[i]
      }
    } else if (node.type === 'not') {
      const m = this.#mark(node.part)
      for (let i = 0; i < count; i++) out[i] = m[i] ^ 1
    } else if (node.type === 'field') {
      const passes = matcher(node.field, node.values)
      this.#byField(node.field, node.differs ? (v) => v !== '' && !passes(v) : passes, out)
    }
    else {
      let find: (t: TextSearch | ValueSearch) => Uint8Array
      if (node.type === 'regex') {
        const pattern = new RegExp(node.source, 'i')
        find = (t) => t.test(pattern)
      } else {
        const low = node.text.toLowerCase()
        if (!low) return out.fill(1)
        find = (t) => t.find(low)
      }
      if (node.place !== 'stack') {
        const m = find(this.#messages)
        for (let i = 0; i < count; i++) out[i] |= m[message[i]]
      }
      if (node.place !== 'message') {
        const m = find(this.#bodies)
        for (let i = 0; i < count; i++) out[i] |= m[body[i]]
      }
      if (node.place === 'any') for (const f of SEARCHED) this.#byValue(f, find(this.#valuesOf(f)), out)
    }
    return out
  }

  #valuesOf(field: FieldId): ValueSearch {
    let search = this.#values.get(field)
    if (!search) this.#values.set(field, (search = new ValueSearch(this.column(field).strings)))
    return search
  }

  /** Marks the entries with a value that passes. */
  #byField(field: FieldId, passes: (value: string) => boolean, out: Uint8Array) {
    this.#byValue(field, Uint8Array.from(this.column(field).strings, (s, i) => (i > 0 && passes(s) ? 1 : 0)), out)
  }
  #byValue(field: FieldId, good: Uint8Array, out: Uint8Array) {
    if (!good.includes(1)) return
    const { key, value, values } = this.column(field)
    let byKey = good
    if (value) byKey = Uint8Array.from(value, (v) => good[v])
    else if (values) byKey = Uint8Array.from(values, (list) => (list.length ? (list.some((v) => good[v]) ? 1 : 0) : good[1]))
    if (!byKey.includes(1)) return
    for (let i = 0; i < out.length; i++) out[i] |= byKey[key[i]]
  }
}

/** What a part means, whatever way it was typed. */
function keyOf(n: Node): string {
  if (n.type === 'and' || n.type === 'or') return `${n.type}(${n.parts.map(keyOf).join(' ')})`
  if (n.type === 'not') return `-${keyOf(n.part)}`
  if (n.type === 'field') return `${n.field}${n.differs ? '!' : ''}=${JSON.stringify(n.values)}`
  return n.type === 'text' ? `${n.place}"${n.text.toLowerCase()}"` : `${n.place}/${n.source}/`
}
