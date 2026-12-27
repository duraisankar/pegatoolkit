import { EMPTY_ID, grow, IdList, type Ids, idsFor, Interner } from '#shared/core/interner.ts'
import { release } from '#shared/core/release.ts'
import { type FieldId, kindOf, KINDS } from './fields.ts'
import { logOf, requestorType, tierOf } from './meaning.ts'
import { Texts } from './texts.ts'
import { type Batch, LISTS, NUMBERS, record, TEXTS, VALUES } from './writer.ts'

export const BLANK = EMPTY_ID

/** The values of one field. Some fields follow from something else of the entry, so the value is looked up by a key. */
export interface Column {
  /** The different values. */
  strings: string[]
  /** What decides an entry's value, by entry. */
  key: Ids
  /** The value for a key. Without it, the key is the value. */
  value?: Uint32Array
  /** The values for a key, for a field that can have several. The first two are empty. */
  values?: Uint32Array[]
}

export interface LogFile {
  /** Its path in the zip, or its name. */
  name: string
  node: string
  size: number
  entries: number
  /** Whether any of its entries has a time. The others are put at the start of the log. */
  dated: boolean
}

/** All entries of all files, in time order. An entry is a line with a time and the lines below it. The files are not kept. */
export interface Log {
  count: number
  /** Lines in all files. */
  lines: number
  files: LogFile[]
  /** ms since 1970, reading the file's time as UTC. */
  time: Float64Array
  /** Entries that have no time in the file, such as a last line that was cut off. They have that of the entry next to them. */
  undated: Set<number>
  /** Index in KINDS. */
  kind: Uint8Array
  /** Where the entry is: its file, its bytes there, and its first line. */
  file: Ids
  start: Ids
  end: Ids
  line: Ids
  /** Text ids of the first line's message and of the lines below. */
  message: Ids
  body: Ids
  /** Lines below the first one. */
  below: Ids
  messages: Texts
  bodies: Texts
  /** What the line says of where a request came from, to find text in. Its parts are fields too. */
  context: Column
  columns: Record<Exclude<FieldId, 'group'>, Column> & { group?: Column }
}

/** Entries of a file, with the ids of the log. */
export class Rows {
  time = new Float64Array(1 << 12)
  ids = record(LISTS, () => new IdList())
  get count() {
    return this.ids.start.count
  }
  /** Leaves out the entries that do not pass. */
  keep(passes: (row: number) => boolean) {
    let to = 0
    for (let i = 0; i < this.count; i++) if (passes(i)) this.time[to++] = this.time[i]
    for (const k of LISTS) this.ids[k].keep(passes)
  }
  release() {
    release(this.time)
    for (const k of LISTS) this.ids[k].release()
  }
}
/** A file that was read to its end. */
export interface Whole {
  name: string
  node: string
  size: number
  lines: number
  rows: Rows
}

/** Whether two files have the same entries, as when one was opened twice. */
export function isSame(a: Whole, b: Whole): boolean {
  const { count } = a.rows
  if (count === 0 || b.rows.count !== count || a.size !== b.size || a.lines !== b.lines) return false
  for (let i = 0; i < count; i++) if (!Object.is(a.rows.time[i], b.rows.time[i])) return false
  return LISTS.every((k) => a.rows.ids[k].isSame(b.rows.ids[k]))
}

/** Puts the log together from batches, in whatever order they come. */
export class LogBuilder {
  #values = record(VALUES, () => new Interner())
  #texts = record(TEXTS, () => new Texts())

  /** Takes over the batches of one writer, and adds them to the rows of their file. */
  from() {
    /** By id of the writer, the id in the log. The first ones are the same in both. */
    const ids = record([...VALUES, ...TEXTS], () => new IdList())
    for (const k of VALUES) for (const id of [0, BLANK]) ids[k].push(id)
    for (const k of TEXTS) ids[k].push(0)
    return async ({ time, ids: own, values, texts }: Batch, rows: Rows) => {
      const at = rows.count
      if (at + time.length > rows.time.length) rows.time = grow(rows.time, Math.max(at + time.length, rows.time.length * 2))
      rows.time.set(time, at)
      for (const k of NUMBERS) rows.ids[k].append(own[k])
      for (const k of VALUES) {
        const { strings } = this.#values[k]
        for (const s of values[k]) ids[k].push(this.#values[k].string(s))
        rows.ids[k].append(own[k], strings.length, ids[k])
      }
      for (const k of TEXTS) {
        for (const id of this.#texts[k].add(texts[k])) ids[k].push(id)
        rows.ids[k].append(own[k], this.#texts[k].count, ids[k])
      }
      for (const list of [time, ...Object.values(own)]) release(list)
      for (const k of TEXTS) await this.#texts[k].settle()
    }
  }

  /** The log of these files. Nothing can be added after. */
  async finish(whole: Whole[]): Promise<Log> {
    for (const k of TEXTS) await this.#texts[k].finish()
    const count = whole.reduce((n, f) => n + f.rows.count, 0)
    const files: LogFile[] = whole.map(({ name, node, size, rows }) => ({ name, node, size, entries: rows.count, dated: true }))
    const undated: number[] = []
    const unordered = new Float64Array(count)
    const fileOf = idsFor(count, files.length)
    let first = 0
    files.forEach((f, n) => {
      const { time } = whole[n].rows
      unordered.set(time.subarray(0, f.entries), first)
      release(time)
      // Entries without a time go with the one after them, or at the end of a file with the one before.
      const last = first + f.entries - 1
      let near = NaN
      f.dated = f.entries === 0 || !unordered.subarray(first, last + 1).every(Number.isNaN)
      if (f.dated) for (let i = first; i <= last; i++) if (Number.isNaN(unordered[i])) undated.push(i)
      const settle = (i: number) => (Number.isNaN(unordered[i]) ? (unordered[i] = near) : (near = unordered[i]))
      for (let i = last; i >= first; i--) settle(i)
      for (let i = first; i <= last; i++) settle(i)
      fileOf.fill(n, first, (first += f.entries))
    })
    // A file without any time goes first.
    const start = unordered.reduce((a, t) => (t < a ? t : a), Infinity)
    for (let i = 0; i < count; i++) if (Number.isNaN(unordered[i])) unordered[i] = Number.isFinite(start) ? start : 0
    const order = timeOrder(unordered, count)
    const time = order ? Float64Array.from(order, (i) => unordered[i]) : unordered
    // Few, so looking for each is no work.
    const without = new Set(undated)
    if (order && without.size) {
      without.clear()
      const wanted = new Set(undated)
      for (let i = 0; i < count; i++) if (wanted.has(order[i])) without.add(i)
    }
    const inOrder = (all: Ids, limit: number): Ids => {
      if (!order) return all
      const out = idsFor(count, limit)
      for (let i = 0; i < count; i++) out[i] = all[order[i]]
      release(all)
      return out
    }
    const column = (k: keyof Rows['ids'], limit: number) => {
      const all = idsFor(count, limit)
      whole.reduce((at, { rows }, n) => (rows.ids[k].moveTo(all, at), at + files[n].entries), 0)
      return inOrder(all, limit)
    }

    const most = Math.max(...whole.map((f) => Math.max(f.size, f.lines))) + 1
    const file = inOrder(fileOf, files.length)
    const texts = record(TEXTS, (k) => column(k, this.#texts[k].count))
    const { rules, context, ...written } = record(VALUES, (k): Column => {
      const strings = this.#values[k].finish()
      return { strings, key: column(k, strings.length) }
    })
    const names = new Interner()
    /** A field that follows from each different value of something else. */
    const derived = (key: Ids, from: readonly string[], read = (s: string) => s): Column => {
      const out = new Interner()
      return { strings: out.strings, key, value: Uint32Array.from(from, (s) => out.string(read(s))) }
    }
    const nodes = files.map((f) => f.node)
    const { level, requestor } = written
    const kinds = level.strings.map((s) => KINDS.indexOf(kindOf(s)))
    return {
      count,
      lines: whole.reduce((n, f) => n + f.lines, 0),
      files,
      time,
      undated: without,
      kind: Uint8Array.from(level.key, (id) => kinds[id]),
      file,
      ...record(NUMBERS, (k) => column(k, most)),
      ...texts,
      messages: this.#texts.message,
      bodies: this.#texts.body,
      context,
      columns: {
        ...written,
        log: derived(file, files.map((f) => logOf(f.name))),
        node: derived(file, nodes),
        tier: derived(file, nodes, tierOf),
        file: derived(file, files.map((f) => f.name)),
        rule: { key: rules.key, values: rules.strings.map((s) => Uint32Array.from(s ? s.split('\n') : [], (r) => names.string(r))), strings: names.strings },
        requestorType: derived(requestor.key, requestor.strings, requestorType),
      },
    }
  }
}

/** The first of an entry's values for a field, or all of them joined. */
export function valueOf(c: Column, row: number): string {
  const key = c.key[row]
  if (c.values) return Array.from(c.values[key], (id) => c.strings[id]).join(', ')
  return c.strings[c.value ? c.value[key] : key]
}

/**
 * The order of entries by time, keeping equal times as they are. Files are
 * nearly in order already, so this merges the stretches that are. Null when
 * nothing has to move.
 */
export function timeOrder(time: Float64Array, count: number): Uint32Array | null {
  let runs = [0]
  for (let i = 1; i < count; i++) if (time[i] < time[i - 1]) runs.push(i)
  if (runs.length === 1) return null
  runs.push(count)
  let from = Uint32Array.from({ length: count }, (_, i) => i)
  let to = new Uint32Array(count)
  while (runs.length > 2) {
    const next = [0]
    for (let r = 0; r + 1 < runs.length; r += 2) {
      const mid = runs[r + 1]
      const end = runs[r + 2] ?? mid
      let [a, b, k] = [runs[r], mid, runs[r]]
      while (a < mid && b < end) to[k++] = time[from[b]] < time[from[a]] ? from[b++] : from[a++]
      while (a < mid) to[k++] = from[a++]
      while (b < end) to[k++] = from[b++]
      next.push(end)
    }
    runs = next
    ;[from, to] = [to, from]
  }
  return from
}
