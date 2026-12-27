/**
 * What follows a `|` in a query: commands that work on the entries found, as in
 * Splunk. Some pass entries on, others turn them into a table. Like Splunk they
 * take the newest entry first, whatever way the list is sorted.
 */
import { type Field, FIELD, fieldNamed } from './fields.ts'
import { BLANK, type Column } from './log.ts'
import { compare, readNumber } from './numbers.ts'
import { QueryError, unquote } from './query.ts'
import { readStamp } from './zone.ts'

interface Aggregate {
  /** count, dc, values, min, max, avg, sum, median, earliest, latest or p1 to p99. */
  does: string
  /** Null for a count of entries. */
  of: string | null
  as: string
}
interface Test {
  column: string
  sign: string
  value: string
}
export type Stage =
  | { does: 'search'; query: string }
  | { does: 'where'; tests: Test[] }
  | { does: 'rex'; from: string; pattern: RegExp }
  | { does: 'head' | 'tail'; count: number }
  | { does: 'dedup'; fields: string[] }
  | { does: 'stats'; aggregates: Aggregate[]; by: string[] }
  | { does: 'top' | 'rare'; field: string; limit: number }
  | { does: 'timechart'; aggregates: Aggregate[]; by: string | null; span: number | null }
  | { does: 'table'; fields: string[] }
  | { does: 'sort'; keys: { column: string; down: boolean }[]; limit: number }

/** Commands that make a table. */
const MAKERS = ['stats', 'top', 'rare', 'timechart', 'table']
/** Commands for which it matters which entries come before. */
const ORDERED = ['head', 'tail', 'dedup']
/** The commands before the one that makes a table, as typed, and what they do. */
export function entryCommands(pipe: string): { texts: string[]; stages: Stage[]; ordered: boolean } {
  const all = parsePipe(pipe)
  const made = all.findIndex((s) => MAKERS.includes(s.does))
  const stages = made < 0 ? all : all.slice(0, made)
  return { texts: cut(pipe).slice(0, stages.length), stages, ordered: stages.some((s) => ORDERED.includes(s.does)) }
}
/** The names that a pattern gives to what it finds. */
export const namesIn = (pattern: RegExp) => [...new Set([...pattern.source.matchAll(/\(\?<(\w+)>/g)].map((m) => m[1]))]

export const COMMANDS: [name: string, example: string][] = [
  ['stats', 'stats count by logger'],
  ['timechart', 'timechart span=1h count by level'],
  ['top', 'top 10 exception'],
  ['rare', 'rare message'],
  ['table', 'table _time node user message'],
  ['rex', 'rex "took (?<ms>\\d+) ms"'],
  ['where', 'where count > 10'],
  ['sort', 'sort -count'],
  ['head', 'head 20'],
  ['tail', 'tail 20'],
  ['dedup', 'dedup user'],
  ['search', 'search timeout'],
]

const TOKEN = /"(?:\\.|[^"\\])*"|[<>=!]=|[<>=(),]|[^\s"<>=!(),]+|!/g

/** Cuts text at each `|` that is not in quotes. */
function cut(text: string): string[] {
  const out = ['']
  for (const [part] of text.matchAll(/"(?:\\.|[^"\\])*"|\/(?:\\.|[^/\\\s])+\/(?=\s|$)|[^|]|\|/gs)) {
    if (part === '|') out.push('')
    else out[out.length - 1] += part
  }
  return out.map((s) => s.trim())
}

export function parsePipe(text: string): Stage[] {
  return cut(text).map((part) => {
    const name = /^\S*/.exec(part)![0].toLowerCase()
    const rest = part.slice(name.length).trim()
    const help = COMMANDS.find(([c]) => c === (name === 'fields' ? 'table' : name))?.[1]
    if (!help) {
      if (!name) throw new QueryError('Add a command after |, such as stats count by logger.')
      throw new QueryError(`There is no command ${name}. Use ${COMMANDS.map(([c]) => c).join(', ')}. To search for a |, put the text in quotes.`)
    }
    const stage = read(name, rest)
    if (!stage) throw new QueryError(`${name} is written like this: | ${help}`)
    return stage
  })
}

/** One command, or null when it is not complete. */
function read(name: string, rest: string): Stage | null {
  const tokens = rest.match(TOKEN) ?? []
  const list = (from: string[]) => from.filter((t) => t !== ',').map(unquote)
  const by = tokens.findIndex((t) => /^by$/i.test(t))
  const main = by < 0 ? tokens : tokens.slice(0, by)
  const groups = by < 0 ? [] : list(tokens.slice(by + 1))
  if (by >= 0 && groups.length === 0) return null
  /** Takes `option=value` out of the tokens. */
  const option = (id: string) => {
    const at = main.findIndex((t, i) => t.toLowerCase() === id && main[i + 1] === '=')
    return at < 0 ? null : (main.splice(at, 3)[2] ?? '')
  }
  const whole = (t: string | null | undefined, otherwise: number) => (t && /^\d+$/.test(t) ? Number(t) : otherwise)

  switch (name) {
    case 'search':
      return rest ? { does: 'search', query: rest } : null
    case 'head':
    case 'tail':
      return tokens.length > 1 || (tokens[0] && !/^\d+$/.test(tokens[0])) ? null : { does: name, count: whole(tokens[0], 10) }
    case 'dedup':
      return tokens.length ? { does: 'dedup', fields: list(tokens) } : null
    case 'table':
    case 'fields':
      return tokens.length ? { does: 'table', fields: list(tokens) } : null
    case 'rex': {
      const from = option('field') ?? 'message'
      const raw = main[0]
      if (main.length !== 1 || raw[0] !== '"') return null
      // Only a quote is escaped here; other backslashes belong to the pattern. Splunk allows (?P<name>).
      const source = raw.slice(1, -1).replace(/\\"/g, '"').replace(/\(\?P</g, '(?<')
      try {
        const pattern = new RegExp(source, 'i')
        return /\(\?<\w+>/.test(source) ? { does: 'rex', from, pattern } : null
      } catch {
        throw new QueryError(`The pattern ${raw} is not valid.`)
      }
    }
    case 'where': {
      const tests: Test[] = []
      for (let i = 0; i < tokens.length; i += 4) {
        const [column, sign, value, and] = tokens.slice(i, i + 4)
        if (value === undefined || !/^(?:[<>]=?|==?|!=)$/.test(sign) || (and !== undefined && (!/^and$/i.test(and) || i + 4 >= tokens.length))) return null
        tests.push({ column: unquote(column), sign, value: unquote(value) })
      }
      return tests.length ? { does: 'where', tests } : null
    }
    case 'sort': {
      const limit = tokens.length > 1 ? whole(tokens[0], 0) : 0
      const keys: { column: string; down: boolean }[] = []
      let down = false
      for (const t of limit ? tokens.slice(1) : tokens) {
        if (t === ',') continue
        if (t === '-' || t === '+') down = t === '-'
        else if (/^(?:desc|asc)$/i.test(t) && keys.length) keys[keys.length - 1].down = /^d/i.test(t)
        else {
          keys.push({ column: unquote(t.replace(/^[-+]/, '')), down: down || t[0] === '-' })
          down = false
        }
      }
      return keys.length ? { does: 'sort', keys, limit } : null
    }
    case 'top':
    case 'rare': {
      const limit = whole(option('limit'), whole(main.length > 1 ? main[0] : null, 10))
      const fields = list(main).filter((t, i) => !(i === 0 && main.length > 1 && /^\d+$/.test(t)))
      return fields.length === 1 && groups.length === 0 ? { does: name, field: fields[0], limit } : null
    }
    case 'stats':
    case 'timechart': {
      const spanText = name === 'timechart' ? option('span') : null
      const span = spanText === null ? null : readSpan(spanText)
      if (span === 0) return null
      const aggregates = readAggregates(main)
      if (!aggregates) return null
      if (name === 'stats') return { does: 'stats', aggregates, by: groups }
      return groups.length > 1 || (groups.length === 1 && aggregates.length > 1) ? null : { does: 'timechart', aggregates, by: groups[0] ?? null, span }
    }
  }
  return null
}

const UNITS: Record<string, number> = { s: 1000, sec: 1000, m: 60_000, min: 60_000, h: 3_600_000, hr: 3_600_000, d: 86_400_000 }
function readSpan(text: string): number {
  const m = /^(\d+)([a-z]+)$/i.exec(text)
  return m ? Number(m[1]) * (UNITS[m[2].toLowerCase()] ?? 0) : 0
}

const SAME: Record<string, string> = { c: 'count', distinct_count: 'dc', mean: 'avg', first: 'latest', last: 'earliest' }
const KNOWN = /^(?:count|dc|values|min|max|avg|sum|median|earliest|latest|p(?:erc)?\d\d?)$/
function readAggregates(tokens: string[]): Aggregate[] | null {
  const out: Aggregate[] = []
  for (let i = 0; i < tokens.length; ) {
    if (tokens[i] === ',') {
      i++
      continue
    }
    const typed = tokens[i++].toLowerCase()
    const does = (SAME[typed] ?? typed).replace(/^perc/, 'p')
    if (!KNOWN.test(does)) return null
    let of: string | null = null
    if (tokens[i] === '(') {
      if (tokens[i + 2] !== ')') return null
      of = unquote(tokens[i + 1])
      i += 3
    }
    if (of === null && does !== 'count') return null
    let as = of === null ? does : `${typed}(${of})`
    if (/^as$/i.test(tokens[i] ?? '')) {
      if (!tokens[i + 1]) return null
      as = unquote(tokens[i + 1])
      i += 2
    }
    out.push({ does, of, as })
  }
  return out.length ? out : null
}

export type Cell = string | number | null
export interface TableColumn {
  name: string
  type: 'text' | 'number' | 'time' | 'percent'
  /** What the entries behind a row have in common: this has the value in the row. Not there for a column that was worked out. */
  by?: string
  /** Values of `by` that a search can't tell from another one, as they differ in letter case only. */
  alike?: string[]
}
export interface Table {
  columns: TableColumn[]
  rows: Cell[][]
  /** Rows there are; `rows` may be cut. */
  total: number
  /** Length of a bar in ms, when this is a chart over time. */
  span: number | null
  /** What a chart is split by. Entries without it are not in the chart. */
  series?: string
  /** How many values of that are not in the chart. */
  omitted?: number
}
/** Rows of a table that are sent to the page. */
export const MAX_ROWS = 10_000
/** Columns of a chart before the rest is added up as OTHER. */
const SERIES = 7

/** What the commands need to know about the log. */
export interface Source {
  time: Float64Array
  /** How far the clock that is shown is ahead of the log's, ms. */
  ahead: number
  /** A field by the name in the query, or null. */
  column: (name: string) => Column | null
  /** Marks the entries that a search matches. */
  mark: (query: string) => Uint8Array
  /** A good length for a bar when none is given, ms. */
  span: (from: number, to: number) => number
}

const isTime = (name: string) => /^_?time$/i.test(name)

/** Runs the commands over entries. Gives the entries left, or a table. */
export function runPipe(stages: Stage[], entries: Uint32Array, log: Source): { entries: Uint32Array; table: Table | null } {
  let table: Table | null = null
  const extracted = new Map<string, Column>()
  const column = (name: string): Column => {
    const c = extracted.get(name) ?? log.column(name)
    if (!c) throw new QueryError(`There is no field ${name}.`)
    return c
  }
  const idOf = (c: Column, row: number) => (c.value ? c.value[c.key[row]] : c.key[row])
  const text = (c: Column, row: number) => (c.values ? Array.from(c.values[c.key[row]], (v) => c.strings[v]).join(', ') : c.strings[idOf(c, row)])

  /** A column with the values that entries were split by. */
  function keyColumn(name: string): TableColumn {
    if (isTime(name)) return { name, type: 'time', by: '_time' }
    const { strings } = column(name)
    const short = extracted.has(name) ? undefined : (fieldNamed(name) && FIELD[fieldNamed(name)!].short) as Field['short']
    const spellings = new Map<string, number>()
    const waysOf = (v: string) => new Set([v, short?.(v) ?? v].map((s) => s.toLowerCase()))
    for (const v of strings.slice(BLANK + 1)) for (const s of waysOf(v)) spellings.set(s, (spellings.get(s) ?? 0) + 1)
    const alike = strings.filter((v, i) => i > BLANK && spellings.get(v.toLowerCase())! > 1)
    return { name, type: 'text', by: name, ...(alike.length && { alike }) }
  }

  /** Splits entries by fields. Those without a value are left out, and one with several counts for each, as in Splunk. */
  function split(rows: Uint32Array, by: (Column | { bucket: (row: number) => number; buckets: number })[]) {
    let at = rows
    let group = new Uint32Array(rows.length)
    let ids: number[][] = [[]]
    for (const c of by) {
      const next = new Map<number, number>()
      const most = 'bucket' in c ? c.buckets : c.strings.length
      const nextIds: number[][] = []
      const nextAt: number[] = []
      const nextGroup: number[] = []
      const put = (i: number, id: number) => {
        const key = group[i] * most + id
        let g = next.get(key)
        if (g === undefined) {
          next.set(key, (g = nextIds.length))
          nextIds.push([...ids[group[i]], id])
        }
        nextAt.push(at[i])
        nextGroup.push(g)
      }
      for (let i = 0; i < at.length; i++) {
        if ('bucket' in c) put(i, c.bucket(at[i]))
        else if (c.values) for (const v of c.values[c.key[at[i]]]) put(i, v)
        else {
          const id = idOf(c, at[i])
          if (id > BLANK) put(i, id)
        }
      }
      at = Uint32Array.from(nextAt)
      group = Uint32Array.from(nextGroup)
      ids = nextIds
    }
    return { at, group, ids }
  }

  /** One value for each group. */
  function aggregate(a: Aggregate, at: Uint32Array, group: Uint32Array, groups: number): Cell[] {
    if (a.of === null) {
      const out = new Array<number>(groups).fill(0)
      for (const g of group) out[g]++
      return out
    }
    if (isTime(a.of)) {
      if (a.does === 'count') return aggregate({ ...a, of: null }, at, group, groups)
      const low = a.does === 'min' || a.does === 'earliest'
      if (!low && a.does !== 'max' && a.does !== 'latest') throw new QueryError(`${a.does} does not work on a time. Use min or max.`)
      const out = new Array<number | null>(groups).fill(null)
      for (let i = 0; i < at.length; i++) {
        const [t, o] = [log.time[at[i]], out[group[i]]]
        if (o === null || (low ? t < o : t > o)) out[group[i]] = t
      }
      return out
    }
    const c = column(a.of)
    if (a.does === 'earliest' || a.does === 'latest') {
      const out = new Array<string | null>(groups).fill(null)
      for (let i = 0; i < at.length; i++) {
        const v = text(c, at[i])
        if (v && (a.does === 'latest' || out[group[i]] === null)) out[group[i]] = v
      }
      return out
    }
    if (a.does === 'count' || a.does === 'dc' || a.does === 'values') {
      const counts = new Array<number>(groups).fill(0)
      const seen = Array.from({ length: a.does === 'count' ? 0 : groups }, () => new Set<number>())
      for (let i = 0; i < at.length; i++) {
        const ids = c.values ? c.values[c.key[at[i]]] : [idOf(c, at[i])]
        for (const id of ids) {
          if (id <= BLANK) continue
          counts[group[i]]++
          seen[group[i]]?.add(id)
        }
      }
      if (a.does === 'count') return counts
      if (a.does === 'dc') return seen.map((s) => s.size)
      return seen.map((s) => [...s].slice(0, 100).map((id) => c.strings[id]).sort().join(', ') + (s.size > 100 ? `, and ${s.size - 100} more` : ''))
    }
    const numbers = c.strings.map(readNumber)
    const all = Array.from({ length: groups }, (): number[] => [])
    for (let i = 0; i < at.length; i++) {
      const v = c.values ? NaN : numbers[idOf(c, at[i])]
      if (!Number.isNaN(v)) all[group[i]].push(v)
    }
    return all.map((v) => {
      if (v.length === 0) return null
      const sum = () => v.reduce((x, y) => x + y, 0)
      if (a.does === 'sum') return sum()
      if (a.does === 'avg') return sum() / v.length
      v.sort((x, y) => x - y)
      if (a.does === 'min') return v[0]
      if (a.does === 'max') return v[v.length - 1]
      if (a.does === 'median') return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2
      const share = Number(a.does.slice(1)) / 100
      return v[Math.max(0, Math.ceil(share * v.length) - 1)]
    })
  }
  const typeOf = (a: Aggregate): TableColumn['type'] => {
    if (a.of !== null && isTime(a.of) && a.does !== 'count') return 'time'
    return a.does === 'values' || a.does === 'earliest' || a.does === 'latest' ? 'text' : 'number'
  }

  for (const s of stages) {
    if (table) {
      table = onTable(s, table)
      continue
    }
    switch (s.does) {
      case 'search': {
        const m = log.mark(s.query)
        entries = entries.filter((r) => m[r])
        break
      }
      case 'where':
        for (const t of s.tests) {
          if (isTime(t.column)) {
            const passes = timeTest(t)
            entries = entries.filter((r) => passes(log.time[r]))
            continue
          }
          const c = column(t.column)
          const good = c.strings.map((v) => (t.sign === '==' ? v === t.value : compare(v, t.sign, t.value)))
          entries = entries.filter((r) => (c.values ? c.values[c.key[r]].some((v) => good[v]) : good[idOf(c, r)]))
        }
        break
      case 'head':
        entries = entries.subarray(Math.max(0, entries.length - s.count))
        break
      case 'tail':
        entries = entries.subarray(0, s.count)
        break
      case 'dedup': {
        const columns = s.fields.map(column)
        const seen = new Set<string>()
        const isNew = (r: number) => {
          const key = columns.map((c) => (c.values ? c.key[r] : idOf(c, r)))
          if (key.some((k) => k <= BLANK)) return false
          const id = key.join(' ')
          return !seen.has(id) && !!seen.add(id)
        }
        entries = entries.toReversed().filter(isNew).reverse()
        break
      }
      case 'rex': {
        const from = column(s.from)
        // Once for each different text, and only for those in the entries left.
        const names = namesIn(s.pattern)
        const made = names.map(() => ({ strings: ['', ''], ids: new Map([['', BLANK]]), value: new Uint32Array(from.strings.length).fill(BLANK) }))
        const done = new Uint8Array(from.strings.length)
        for (const r of entries) {
          const id = idOf(from, r)
          if (done[id]) continue
          done[id] = 1
          const m = s.pattern.exec(from.strings[id])
          if (!m) continue
          names.forEach((name, k) => {
            const v = m.groups![name] ?? ''
            let at = made[k].ids.get(v)
            if (at === undefined) made[k].ids.set(v, (at = made[k].strings.push(v) - 1))
            made[k].value[id] = at
          })
        }
        const key = from.value ? Uint32Array.from(from.key, (k) => from.value![k]) : from.key
        names.forEach((name, k) => extracted.set(name, { strings: made[k].strings, key, value: made[k].value }))
        break
      }
      case 'table': {
        const columns = s.fields.map((f) => (isTime(f) ? null : column(f)))
        table = {
          columns: s.fields.map(keyColumn),
          rows: Array.from(entries.toReversed(), (r) => columns.map((c) => (c ? text(c, r) : log.time[r]))),
          total: entries.length,
          span: null,
        }
        break
      }
      case 'stats': {
        const by = s.by.map(column)
        const { at, group, ids } = split(entries, by)
        const groups = by.length ? ids.length : 1
        const values = s.aggregates.map((a) => aggregate(a, at, group, groups))
        const rows = Array.from({ length: groups }, (_, g): Cell[] => [...by.map((c, k) => c.strings[ids[g][k]]), ...values.map((v) => v[g])])
        table = {
          columns: [...s.by.map(keyColumn), ...s.aggregates.map((a): TableColumn => ({ name: a.as, type: typeOf(a) }))],
          rows: order(rows, by.map((_, k) => ({ at: k, down: false }))),
          total: rows.length,
          span: null,
        }
        break
      }
      case 'top':
      case 'rare': {
        const c = column(s.field)
        const { group, ids } = split(entries, [c])
        const counts = aggregate({ does: 'count', of: null, as: '' }, group, group, ids.length) as number[]
        const rows = ids.map(([id], g): Cell[] => [c.strings[id], counts[g], (counts[g] / Math.max(1, group.length)) * 100])
        table = {
          columns: [keyColumn(s.field), { name: 'count', type: 'number' }, { name: 'percent', type: 'percent' }],
          rows: order(rows, [{ at: 1, down: s.does === 'top' }, { at: 0, down: false }]).slice(0, s.limit),
          total: Math.min(s.limit, rows.length),
          span: null,
        }
        break
      }
      case 'timechart':
        table = timechart(s, entries)
        break
      case 'sort':
        throw new QueryError('sort works on a table. Put stats, top or table before it.')
    }
  }
  if (table && table.rows.length > MAX_ROWS) table = { ...table, rows: table.rows.slice(0, MAX_ROWS) }
  return { entries, table }

  function timechart(s: Stage & { does: 'timechart' }, rows: Uint32Array): Table {
    if (rows.length === 0) return { columns: [{ name: '_time', type: 'time', by: '_time' }], rows: [], total: 0, span: s.span ?? 1 }
    const [from, to] = [log.time[rows[0]], log.time[rows[rows.length - 1]]]
    const span = s.span ?? log.span(from, to)
    const barOf = (ms: number) => Math.floor((ms + log.ahead) / span)
    const start = barOf(from)
    const bars = barOf(to) - start + 1
    if (bars > MAX_ROWS) throw new QueryError(`That span gives ${bars.toLocaleString('en')} bars. Use a longer one.`)
    const bucket = { bucket: (r: number) => barOf(log.time[r]) - start, buckets: bars }
    const empty = (a: Aggregate) => (a.does === 'count' || a.does === 'dc' || a.does === 'sum' ? 0 : null)
    const out = Array.from({ length: bars }, (_, i): Cell[] => [(start + i) * span - log.ahead])
    const columns: TableColumn[] = [{ name: '_time', type: 'time', by: '_time' }]
    let omitted = 0
    if (s.by === null) {
      const { at, group, ids } = split(rows, [bucket])
      for (const a of s.aggregates) {
        columns.push({ name: a.as, type: typeOf(a) })
        for (const row of out) row.push(empty(a))
        aggregate(a, at, group, ids.length).forEach((v, g) => (out[ids[g][0]][columns.length - 1] = v))
      }
    } else {
      const [a] = s.aggregates
      const c = column(s.by)
      const { at, group, ids } = split(rows, [bucket, c])
      const sizes = new Map<number, number>()
      for (const g of group) sizes.set(ids[g][1], (sizes.get(ids[g][1]) ?? 0) + 1)
      const kept = [...sizes].sort((x, y) => y[1] - x[1]).slice(0, SERIES).map(([id]) => id)
      const adds = a.does === 'count' || a.does === 'sum' // others can't be added up
      const other = adds && sizes.size > kept.length
      if (!adds) omitted = sizes.size - kept.length
      for (const id of kept) columns.push({ name: c.strings[id], type: typeOf(a) })
      if (other) columns.push({ name: 'OTHER', type: 'number' })
      for (const row of out) for (let k = 1; k < columns.length; k++) row.push(empty(a))
      aggregate(a, at, group, ids.length).forEach((v, g) => {
        const k = kept.indexOf(ids[g][1])
        if (k >= 0) out[ids[g][0]][k + 1] = v
        else if (other) out[ids[g][0]][kept.length + 1] = (out[ids[g][0]][kept.length + 1] as number) + ((v as number) ?? 0)
      })
    }
    return { columns, rows: out, total: bars, span, ...(s.by !== null && { series: s.by }), ...(omitted && { omitted }) }
  }
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Compares times with one as the log writes it. */
function timeTest({ sign, value }: Test): (ms: number | null) => boolean {
  const wanted = readStamp(value)
  if (Number.isNaN(wanted)) throw new QueryError('Write a time as the log does, such as "2026-01-05 09:00:00,123".')
  return (ms) => ms !== null && compare(ms, sign, String(wanted))
}

function order(rows: Cell[][], keys: { at: number; down: boolean }[]): Cell[][] {
  return rows.sort((x, y) => {
    for (const { at, down } of keys) {
      const [a, b] = [x[at], y[at]]
      // Nothing goes last either way.
      if (a === null || b === null) {
        if (a !== b) return a === null ? 1 : -1
        continue
      }
      const d = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b))
      if (d !== 0) return down ? -d : d
    }
    return 0
  })
}

/** A command that comes after a table was made. */
function onTable(s: Stage, t: Table): Table {
  const at = (name: string) => {
    const i = t.columns.findIndex((c) => c.name.toLowerCase() === name.toLowerCase())
    if (i < 0) throw new QueryError(`The table has no column ${name}. It has ${t.columns.map((c) => c.name).join(', ')}.`)
    return i
  }
  const give = (rows: Cell[][]): Table => ({ ...t, rows, total: rows.length, span: null })
  switch (s.does) {
    case 'sort': {
      const rows = order([...t.rows], s.keys.map((k) => ({ at: at(k.column), down: k.down })))
      return give(s.limit ? rows.slice(0, s.limit) : rows)
    }
    case 'head':
      return give(t.rows.slice(0, s.count))
    case 'tail':
      return give(t.rows.slice(-s.count))
    case 'where': {
      const tests = s.tests.map((x) => ({ ...x, at: at(x.column) }))
      const checks = tests.map((x) => {
        const { type } = t.columns[x.at]
        if (type === 'time') return timeTest(x)
        return (v: Cell) => (x.sign === '==' && typeof v === 'string' ? v === x.value : compare(v, x.sign, x.value))
      })
      return give(t.rows.filter((r) => tests.every((x, i) => checks[i](r[x.at] as never))))
    }
    case 'table': {
      const picks = s.fields.map(at)
      // Without all it was split by, a row no longer tells which entries it stands for.
      const whole = t.columns.every((c, i) => !c.by || picks.includes(i))
      const columns = picks.map((i) => (whole ? t.columns[i] : { name: t.columns[i].name, type: t.columns[i].type }))
      return { ...t, columns, rows: t.rows.map((r) => picks.map((i) => r[i])), span: null }
    }
    case 'dedup': {
      const picks = s.fields.map(at)
      const seen = new Set<string>()
      return give(t.rows.filter((r) => {
        const id = JSON.stringify(picks.map((i) => r[i]))
        return !seen.has(id) && seen.add(id)
      })) // prettier-ignore
    }
    default:
      throw new QueryError(`${s.does} works on entries, so put it before the command that makes the table.`)
  }
}
