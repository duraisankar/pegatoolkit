/** Answers questions about an open log, one at a time. It runs in a worker. */
import { Interner } from '#shared/core/interner.ts'
import { type Named, partsOf, readData } from './data.ts'
import { type Field, FIELDS, type FieldId, fieldNamed, KINDS } from './fields.ts'
import { addGroups, type Group, groupsIn } from './groups.ts'
import { BLANK, type Column, type Log, valueOf } from './log.ts'
import { HASHED } from './meaning.ts'
import { entryCommands, parsePipe, runPipe, type Source, type Stage, type Table } from './pipe.ts'
import { clauses, fieldOf, fieldTest, type Node, parseQuery, splitPipe } from './query.ts'
import type { Texts } from './texts.ts'
import { stamp } from './zone.ts'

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
  /** Its time is that of the entry next to it, as it has none itself. */
  undated?: boolean
}
export interface Details extends Omit<Row, 'below'> {
  /** The values of an alert or event. */
  data: Named[]
  body: string
  file: string
  line: number
}

/** Bytes of a message in the list: when cut to fit, and in full, where a huge one would only slow the list down. */
const MESSAGE = 600
const FULL_MESSAGE = 10_000
/** Bar lengths that read well, in seconds. */
const STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 604800]
/**
 * Fields that plain words look in, besides the message and what is below it.
 * All hold text of the entry itself. A name that comes from elsewhere, such as
 * that of the file, or a word of this viewer, such as Browser for a requestor,
 * would find entries that do not have the word.
 */
const SEARCHED: FieldId[] = ['level', 'thread', 'pegaThread', 'tenant', 'app', 'logger', 'requestor', 'user', 'request', 'host', 'ip', 'service', 'connector', 'alert', 'hash']
/** A text that can only be a time, or a part of one that has minutes or a month. A number alone is not, or 404 would find what was logged in that millisecond. */
const TIME = /^(?=.*(?:\d\d:\d\d|\d{4}-\d\d))[\d :-]+(?:[.,]\d{0,3})?$/
const stepFor = (length: number, bars: number) => 1000 * (STEPS.find((s) => length / 1000 / s <= bars) ?? STEPS[STEPS.length - 1])
/** Bytes of marks kept for the next query. There is a byte for each entry and part of a query. */
const KEPT = 8 << 20

export class Engine {
  log: Log
  #marks = new Map<string, Uint8Array>()
  /** The entries of the last search, in time order. */
  matched: Uint32Array = new Uint32Array(0)

  constructor(log: Log) {
    this.log = log
  }

  async column(field: FieldId): Promise<Column> {
    if (field === 'group') await addGroups(this.log)
    return this.log.columns[field]!
  }

  /** The different levels in the log, with a blank one when entries have none. */
  levels(): string[] {
    const { strings, key } = this.log.columns.level
    return [...strings.slice(BLANK + 1), ...(key.includes(BLANK) ? [''] : [])]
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

  async search(q: Request): Promise<Result> {
    const parts = clauses(parseQuery(q.query))
    const marks: Uint8Array[] = []
    for (const p of parts) marks.push(await this.#mark(p))
    const [lo, hi] = this.between(q.range)
    const pipe = splitPipe(q.query)[1]
    const stages = pipe === null ? [] : parsePipe(pipe)
    const all = this.#all(marks, lo, hi)
    const { entries: matched, table } = runPipe(stages, all, await this.#sourceFor(stages, all, q.ahead ?? 0))
    this.matched = matched
    const { time } = this.log
    const before = pipe === null ? [] : entryCommands(pipe).stages
    const facets: Facet[] = []
    for (const f of q.facets) {
      // A facet counts what its other values would add, so it leaves out its own part of the query.
      const others = marks.filter((_, i) => fieldOf(parts[i]) !== f.field)
      facets.push(await this.facet(f.field, others.length === marks.length ? matched : await this.#after(before, this.#all(others, lo, hi), q.ahead), f.find, f.limit))
    }
    return {
      count: matched.length,
      histogram: this.histogram(matched, q.range ?? [time[0], time[time.length - 1]], q.bars, q.ahead),
      facets,
      extent: matched.length ? [time[matched[0]], time[matched[matched.length - 1]]] : null,
      table,
    }
  }

  /** The values to offer for a field: those of the entries that the rest of a query finds. The last search stays as it is. */
  async choices(query: string, range: Range | null, field: FieldId, find: string, limit: number): Promise<Facet> {
    const marks: Uint8Array[] = []
    for (const p of clauses(parseQuery(query))) if (fieldOf(p) !== field) marks.push(await this.#mark(p))
    const pipe = splitPipe(query)[1]
    return this.facet(field, await this.#after(pipe === null ? [] : entryCommands(pipe).stages, this.#all(marks, ...this.between(range))), find, limit)
  }
  /** What commands that only pass entries on leave of some. */
  async #after(stages: Stage[], entries: Uint32Array, ahead = 0): Promise<Uint32Array> {
    return stages.length === 0 ? entries : runPipe(stages, entries, await this.#sourceFor(stages, entries, ahead)).entries
  }

  /** What the commands after a `|` can ask. What has to be unpacked for them is read first, as they run in one go. */
  async #sourceFor(stages: Stage[], entries: Uint32Array, ahead: number): Promise<Source> {
    const { log } = this
    const marks = new Map<string, Uint8Array>()
    for (const s of stages) {
      if (s.does !== 'search') continue
      const node = parseQuery(s.query)
      marks.set(s.query, node ? await this.#mark(node) : new Uint8Array(log.count).fill(1))
    }
    // A name is a whole value somewhere in a command.
    const named = JSON.stringify(stages).toLowerCase()
    const whole = new Map<string, Column>()
    if (named.includes('"message"')) whole.set('message', await wholeTexts(log.messages, log.message, entries))
    if (named.includes('"stack"')) whole.set('stack', await wholeTexts(log.bodies, log.body, entries))
    if (named.includes('"group"')) await addGroups(log)
    return {
      time: log.time,
      ahead,
      column: (name) => {
        const field = fieldNamed(name)
        return field ? log.columns[field]! : (whole.get(name.toLowerCase()) ?? null)
      },
      mark: (query) => marks.get(query)!,
      span: (from, to) => stepFor(to - from, 100),
    }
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

  /** The most common values of a field, and how many of these entries, or of all, have each. */
  async facet(field: FieldId, rows: Uint32Array | null, find: string, limit: number): Promise<Facet> {
    const { strings, key, value, values } = await this.column(field)
    let counts = new Uint32Array(value?.length ?? values?.length ?? strings.length)
    if (rows) for (let i = 0; i < rows.length; i++) counts[key[rows[i]]]++
    else for (let i = 0; i < key.length; i++) counts[key[i]]++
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

  /** The facets with something to choose from: at least two values in the whole log. */
  async choosable(): Promise<FieldId[]> {
    const out: FieldId[] = []
    for (const f of FIELDS as readonly Field[]) if (f.facet && (await this.facet(f.id as FieldId, null, '', 0)).total > 1) out.push(f.id as FieldId)
    return out
  }

  /** The entries at some places in the last search, for the list. */
  async rows(places: number[], fields: FieldId[], full = false): Promise<Row[]> {
    const { log } = this
    const found = places.filter((p) => p >= 0 && p < this.matched.length).map((p) => this.matched[p])
    const titles = await this.#titles(found, full ? FULL_MESSAGE : MESSAGE)
    const columns: [FieldId, Column][] = []
    for (const f of fields) columns.push([f, await this.column(f)])
    return found.map((row, i) => ({
      row,
      time: log.time[row],
      kind: log.kind[row],
      message: titles[i],
      below: log.below[row],
      ...(this.#isUndated(row) && { undated: true }),
      fields: Object.fromEntries(columns.map(([f, c]) => [f, valueOf(c, row)])),
    }))
  }
  #isUndated = (row: number) => this.log.undated.has(row) || !this.log.files[this.log.file[row]].dated
  /** The messages, or where one says nothing, the first line below that does. */
  async #titles(rows: number[], limit: number): Promise<string[]> {
    const { log } = this
    const messages = (await log.messages.read(rows.map((r) => log.message[r]), limit)).map((s) => s.trim())
    const empty = messages.map((s) => !s || /^\S*:$/.test(s))
    const bodies = await log.bodies.read(rows.map((r, i) => (empty[i] ? log.body[r] : 0)), limit)
    const { alert } = log.columns
    return messages.map((message, i) => {
      if (alert.key[rows[i]] !== BLANK) message = `${valueOf(alert, rows[i])}: ${message}`
      if (!empty[i]) return log.messages.sizeOf(log.message[rows[i]]) > limit ? `${message}…` : message
      const below = bodies[i].split('\n').map((l) => l.trim()).filter(Boolean)
      // The status that Pega logs every few minutes says something on each line.
      const more = below.some((l) => l.startsWith('Total memory:')) ? below.join(', ') : (below[0] ?? '')
      return `${message} ${more}`.trim()
    })
  }

  async details(row: number): Promise<Details> {
    const { log } = this
    const [message] = await log.messages.read([log.message[row]])
    const [body] = await log.bodies.read([log.body[row]])
    await addGroups(log)
    const holdsData = log.columns.alert.key[row] !== BLANK || log.columns.event.key[row] !== BLANK
    return {
      row,
      time: log.time[row],
      kind: log.kind[row],
      message,
      ...(holdsData ? readData(body.replace(/\r/g, '')) : { data: [], body: body.replace(/\r/g, '') }),
      file: log.files[log.file[row]].name,
      line: log.line[row],
      ...(this.#isUndated(row) && { undated: true }),
      fields: Object.fromEntries(FIELDS.map((f) => [f.id, valueOf(log.columns[f.id]!, row)])),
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

  async groups(errorsOnly: boolean, limit: number): Promise<{ groups: Group[]; total: number; entries: number }> {
    await addGroups(this.log)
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
    // A part of it would keep all of its memory.
    return n < out.length ? out.slice(0, n) : out
  }

  /** Marks the entries that match a part, from memory when it was asked before. */
  async #mark(node: Node): Promise<Uint8Array> {
    const id = keyOf(node)
    let marks = this.#marks.get(id)
    if (marks) this.#marks.delete(id) // to put it back as the newest
    else marks = await this.#work(node)
    this.#marks.set(id, marks)
    while (this.#marks.size > 1 && this.#marks.size * marks.length > KEPT) this.#marks.delete(this.#marks.keys().next().value!)
    return marks
  }

  async #work(node: Node): Promise<Uint8Array> {
    const { count, message, body, messages, bodies } = this.log
    const out = new Uint8Array(count)
    if (node.type === 'and' || node.type === 'or') {
      const all = node.type === 'and'
      if (all) out.fill(1)
      for (const p of node.parts) {
        const m = await this.#mark(p)
        if (all) for (let i = 0; i < count; i++) out[i] &= m[i]
        else for (let i = 0; i < count; i++) out[i] |= m[i]
      }
    } else if (node.type === 'not') {
      const m = await this.#mark(node.part)
      for (let i = 0; i < count; i++) out[i] = m[i] ^ 1
    } else if (node.type === 'field') {
      await this.#byField(node.field, fieldTest(node), out)
    } else {
      const low = node.type === 'text' ? node.text.toLowerCase() : ''
      if (node.type === 'text' && !low) return out.fill(1)
      const pattern = node.type === 'regex' ? new RegExp(node.source, 'i') : null
      const find = (t: Texts) => (pattern ? t.test(pattern) : t.find(low))
      if (node.place !== 'stack') {
        const m = await find(messages)
        for (let i = 0; i < count; i++) out[i] |= m[message[i]]
      }
      if (node.place !== 'message') {
        const m = await find(bodies)
        for (let i = 0; i < count; i++) out[i] |= m[body[i]]
      }
      if (node.place === 'any') {
        const passes = (v: string) => (pattern ? pattern.test(v) : v.toLowerCase().includes(low))
        for (const f of SEARCHED) await this.#byField(f, passes, out)
        this.#byColumn(this.log.context, passes, out)
        this.#byHash(passes, out)
        this.#byTime(pattern, low, out)
      }
    }
    return out
  }

  /** The line with the hash of an exception is not an entry of its own, and an alert for one is taken apart, but their words are in the file. */
  #byHash(passes: (text: string) => boolean, out: Uint8Array) {
    const { hash, alert } = this.log.columns
    const [line, parts] = [new Uint8Array(out.length), new Uint8Array(out.length)]
    this.#byColumn(hash, (v) => v !== '' && passes(HASHED + v), line)
    this.#byColumn(hash, (v) => v !== '' && partsOf(v).some(passes), parts)
    for (let i = 0; i < out.length; i++) out[i] |= alert.key[i] === BLANK ? line[i] : parts[i]
  }
  /** Marks the entries whose time, as the log writes it, has a text that looks like one, or matches a pattern with a `:`. */
  #byTime(pattern: RegExp | null, low: string, out: Uint8Array) {
    if (pattern ? !pattern.source.includes(':') : !TIME.test(low)) return
    const [clock, ms] = low.trim().split(/[.,]/)
    const { time } = this.log
    let second = NaN
    let hit = false
    for (let i = 0; i < time.length; i++) {
      const now = Math.floor(time[i] / 1000)
      if (now !== second) {
        second = now
        const text = stamp(now * 1000).slice(0, 19)
        hit = pattern ? pattern.test(text) : ms === undefined ? text.includes(clock) : text.endsWith(clock)
      }
      if (hit && !out[i] && !this.#isUndated(i) && (!ms || String(time[i] % 1000).padStart(3, '0').startsWith(ms))) out[i] = 1
    }
  }
  /** Marks the entries with a value that passes. */
  async #byField(field: FieldId, passes: (value: string) => boolean, out: Uint8Array) {
    this.#byColumn(await this.column(field), passes, out)
  }
  #byColumn({ strings, key, value, values }: Column, passes: (value: string) => boolean, out: Uint8Array) {
    const good = Uint8Array.from(strings, (s, i) => (i > 0 && passes(s) ? 1 : 0))
    if (!good.includes(1)) return
    let byKey = good
    if (value) byKey = Uint8Array.from(value, (v) => good[v])
    else if (values) byKey = Uint8Array.from(values, (list) => (list.length ? (list.some((v) => good[v]) ? 1 : 0) : good[1]))
    if (!byKey.includes(1)) return
    for (let i = 0; i < out.length; i++) out[i] |= byKey[key[i]]
  }
}

/** The messages or stack traces of some entries as a field. Only these are unpacked. */
async function wholeTexts(texts: Texts, key: Column['key'], entries: Uint32Array): Promise<Column> {
  const used = new Uint8Array(texts.count)
  for (let i = 0; i < entries.length; i++) used[key[entries[i]]] = 1
  const ids = Uint32Array.from(used, (_, id) => id).filter((id) => used[id])
  const values = new Interner()
  const value = new Uint32Array(texts.count).fill(BLANK)
  ;(await texts.read(ids)).forEach((s, i) => (value[ids[i]] = values.string(s.trim())))
  return { strings: values.strings, key, value }
}

/** What a part means, whatever way it was typed. */
function keyOf(n: Node): string {
  if (n.type === 'and' || n.type === 'or') return `${n.type}(${n.parts.map(keyOf).join(' ')})`
  if (n.type === 'not') return `-${keyOf(n.part)}`
  if (n.type === 'field') return `${n.field}${n.differs ? '!' : ''}${n.order ?? '='}${JSON.stringify(n.values)}`
  return n.type === 'text' ? `${n.place}"${n.text.toLowerCase()}"` : `${n.place}/${n.source}/`
}
