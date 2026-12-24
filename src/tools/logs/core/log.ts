import { EMPTY_ID, grow, Interner } from '#shared/core/interner.ts'
import { type FieldId, kindOf, KINDS } from './fields.ts'
import { type Health, readBody, readContext, requestorType, tierOf } from './meaning.ts'
import { type TextPart, Texts } from './texts.ts'

export const BLANK = EMPTY_ID

/** The values of one field. Many fields follow from another part of the entry, so the value is looked up by a key. */
export interface Column {
  /** The different values. */
  strings: string[]
  /** What decides an entry's value, by entry. */
  key: Uint32Array
  /** The value for a key. Without it, the key is the value. */
  value?: Uint32Array
  /** The values for a key, for a field that can have several. */
  values?: Uint32Array[]
}

export interface LogFile {
  /** Its path in the zip, or its name. */
  name: string
  node: string
  size: number
  entries: number
}

/** All entries of all files, in time order. An entry is a line with a time and the lines below it. */
export interface Log {
  count: number
  /** Lines in all files. */
  lines: number
  files: LogFile[]
  bytes: Uint8Array[]
  /** ms since 1970, reading the file's time as UTC. */
  time: Float64Array
  /** Index in KINDS. */
  kind: Uint8Array
  /** Where the entry is: its file, its bytes there, and its first line. */
  file: Uint32Array
  start: Uint32Array
  end: Uint32Array
  line: Uint32Array
  /** Text ids of the first line's message and of the lines below. */
  message: Uint32Array
  body: Uint32Array
  messages: Texts
  bodies: Texts
  columns: Record<Exclude<FieldId, 'group'>, Column> & { group?: Column }
  /** What the server's status blocks say, by body. */
  health: Map<number, Health>
}

const WRITTEN = ['level', 'thread', 'pegaThread', 'tenant', 'app', 'logger', 'requestor', 'user', 'context', 'hash'] as const
type Written = (typeof WRITTEN)[number]
const PER_ENTRY = ['start', 'end', 'line', 'message', 'body'] as const
type PerEntry = Record<(typeof PER_ENTRY)[number], Uint32Array>
const IN_CONTEXT = ['host', 'ip', 'service', 'request', 'connector'] as const
type InContext = (typeof IN_CONTEXT)[number]

/** Values of a field in one file. */
interface PartColumn {
  strings: string[]
  /** By entry, or by context for what is read from it. */
  ids: Uint32Array
}
/** The entries of one file, in the order of the file. Files are read apart from each other, then joined. */
export interface Part {
  file: LogFile
  bytes: Uint8Array<ArrayBuffer>
  lines: number
  time: Float64Array
  at: PerEntry
  messages: TextPart
  bodies: TextPart
  written: Record<Exclude<Written, 'context'>, PartColumn>
  /** The context of each entry, and what the contexts say. */
  context: Uint32Array
  inContext: Record<InContext, PartColumn>
}

const record = <K extends string, V>(keys: readonly K[], value: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, value(k)])) as Record<K, V>

/** Takes the entries of one file from a format. */
export class LogWriter {
  #name: string
  #node: string
  #buf: Uint8Array<ArrayBuffer>
  #count = 0
  #size = 1 << 12
  #time = new Float64Array(this.#size)
  #at: PerEntry = record(PER_ENTRY, () => new Uint32Array(this.#size))
  #keys = record(WRITTEN, () => new Uint32Array(this.#size))
  #values = record(WRITTEN, () => new Interner())
  #messages: Texts
  #bodies: Texts
  #folded = false
  /** The line after the last entry. */
  #next = 1

  constructor(name: string, node: string, bytes: Uint8Array<ArrayBuffer>) {
    this.#name = name
    this.#node = node
    this.#buf = bytes
    this.#messages = new Texts([bytes])
    this.#bodies = new Texts([bytes])
  }

  /** Starts an entry at a byte and line of the file. */
  begin(start: number, line: number, time: number) {
    const row = this.#count++
    if (row === this.#size) this.#grow()
    this.#time[row] = time
    this.#at.start[row] = start
    this.#at.line[row] = line
    this.#at.message[row] = this.#at.body[row] = 0
    for (const k of WRITTEN) this.#keys[k][row] = BLANK
  }
  /** Sets a field to a stretch of the file. */
  set(id: Written, from: number, to: number) {
    this.#keys[id][this.#count - 1] = this.#values[id].bytes(this.#buf, from, to)
  }
  message(from: number, to: number) {
    this.#at.message[this.#count - 1] = this.#messages.add(0, from, to)
  }
  /** Ends the entry. The lines below it are from `below` up to `next`, where the next entry starts, on `line`. */
  end(below: number, next: number, line: number) {
    const row = this.#count - 1
    this.#next = line
    this.#at.end[row] = next
    if (this.#folded) this.#folded = false
    else {
      const b = this.#buf
      while (next > below && (b[next - 1] === 10 || b[next - 1] === 13)) next--
      this.#at.body[row] = this.#bodies.add(0, below, next)
    }
  }

  /**
   * Makes the current entry part of the one before it, when that has the same
   * thread and logger, and keeps a stretch of it as a field there. False when
   * it has to stay an entry.
   */
  fold(id: Written, from: number, to: number): boolean {
    const row = this.#count - 1
    const before = row - 1
    if (before < 0) return false
    for (const k of ['thread', 'logger'] as const) if (this.#keys[k][row] !== this.#keys[k][before]) return false
    this.#count--
    this.set(id, from, to)
    this.#folded = true
    return true
  }

  #grow() {
    const size = (this.#size *= 2)
    this.#time = grow(this.#time, size)
    for (const k of PER_ENTRY) this.#at[k] = grow(this.#at[k], size)
    for (const k of WRITTEN) this.#keys[k] = grow(this.#keys[k], size)
  }

  finish(): Part {
    const count = this.#count
    const time = this.#time.slice(0, count)
    // Entries without a time go with the one after them.
    for (let i = count - 1, next = 0; i >= 0; i--) {
      if (Number.isNaN(time[i])) time[i] = next
      else next = time[i]
    }
    const contexts = this.#values.context.strings.map(readContext)
    return {
      file: { name: this.#name, node: this.#node, size: this.#buf.length, entries: count },
      bytes: this.#buf,
      lines: this.#next - 1,
      time,
      at: record(PER_ENTRY, (k) => this.#at[k].slice(0, count)),
      messages: this.#messages.part(),
      bodies: this.#bodies.part(),
      written: record(WRITTEN.filter((k) => k !== 'context'), (k) => ({ strings: this.#values[k].strings, ids: this.#keys[k].slice(0, count) })),
      context: this.#keys.context.slice(0, count),
      inContext: record(IN_CONTEXT, (k) => {
        const values = new Interner()
        return { strings: values.strings, ids: Uint32Array.from(contexts, (c) => values.string(c[k])) }
      }),
    }
  }
}

/** The buffers of a part, to move it from a worker. */
export const buffersOf = (p: Part): ArrayBuffer[] =>
  [p.bytes, p.time, p.context, ...[p.at, p.messages, p.bodies].flatMap((o) => Object.values(o)), ...[p.written, p.inContext].flatMap((o) => Object.values(o).map((c) => c.ids))].map((a) => a.buffer as ArrayBuffer) // prettier-ignore

/** Puts the entries of all files together, in time order. */
export function joinParts(parts: Part[]): Log {
  const starts = [0]
  for (const p of parts) starts.push(starts[starts.length - 1] + p.time.length)
  const count = starts[parts.length]
  const times = new Float64Array(count)
  parts.forEach((p, n) => times.set(p.time, starts[n]))
  const order = timeOrder(times, count)
  const time = order ? new Float64Array(count) : times
  if (order) for (let i = 0; i < count; i++) time[i] = times[order[i]]

  /** A number for each entry, in time order. */
  const perEntry = (fill: (p: Part, out: Uint32Array, n: number) => void) => {
    const all = new Uint32Array(count)
    parts.forEach((p, n) => fill(p, all.subarray(starts[n], starts[n + 1]), n))
    if (!order) return all
    const out = new Uint32Array(count)
    for (let i = 0; i < count; i++) out[i] = all[order[i]]
    return out
  }
  const through = (ids: Uint32Array, key: Uint32Array, out: Uint32Array) => {
    for (let i = 0; i < key.length; i++) out[i] = ids[key[i]]
  }
  /** Gives equal values of different files one id. Returns what each part's ids became. */
  const same = (columns: PartColumn[]): { strings: string[]; ids: Uint32Array[] } => {
    if (columns.length === 1) return { strings: columns[0].strings, ids: [Uint32Array.from(columns[0].strings, (_, id) => id)] }
    const all = new Interner()
    const ids = columns.map((c) => Uint32Array.from(c.strings, (s) => all.string(s)))
    return { strings: all.strings, ids }
  }
  const written = (id: Exclude<Written, 'context'>): Column => {
    const { strings, ids } = same(parts.map((p) => p.written[id]))
    return { strings, key: perEntry((p, out, n) => through(ids[n], p.written[id].ids, out)) }
  }

  const files = parts.map((p) => p.file)
  const bytes = parts.map((p) => p.bytes)
  const [messages, bodies] = [new Texts(bytes), new Texts(bytes)]
  const messageIds = parts.map((p, n) => messages.addAll(p.messages, n))
  const bodyIds = parts.map((p, n) => bodies.addAll(p.bodies, n))
  const at = {
    file: perEntry((_, out, n) => out.fill(n)),
    start: perEntry((p, out) => out.set(p.at.start)),
    end: perEntry((p, out) => out.set(p.at.end)),
    line: perEntry((p, out) => out.set(p.at.line)),
    message: perEntry((p, out, n) => through(messageIds[n], p.at.message, out)),
    body: perEntry((p, out, n) => through(bodyIds[n], p.at.body, out)),
  }

  /** A field that follows from each different value of something else. */
  const derived = (key: Uint32Array, from: readonly string[], read: (s: string) => string): Column => {
    const out = new Interner()
    return { strings: out.strings, key, value: Uint32Array.from(from, (s) => out.string(read(s))) }
  }
  // Contexts are not compared between files: only what they say counts, and most differ.
  const firsts = [0]
  for (const p of parts) firsts.push(firsts[firsts.length - 1] + p.inContext.host.ids.length)
  const context = perEntry((p, out, n) => {
    for (let i = 0; i < out.length; i++) out[i] = firsts[n] + p.context[i]
  })
  const ofContext = (id: InContext): Column => {
    const { strings, ids } = same(parts.map((p) => p.inContext[id]))
    const value = new Uint32Array(firsts[parts.length])
    parts.forEach((p, n) => through(ids[n], p.inContext[id].ids, value.subarray(firsts[n], firsts[n + 1])))
    return { strings, key: context, value }
  }

  const level = written('level')
  const kinds = Uint8Array.from(level.strings, (s) => KINDS.indexOf(kindOf(s)))
  const kind = new Uint8Array(count)
  for (let i = 0; i < count; i++) kind[i] = kinds[level.key[i]]

  // What stack traces say, worked out once for each different one.
  const [exceptions, causes, rules] = [new Interner(), new Interner(), new Interner()]
  const exceptionOf = new Uint32Array(bodies.count).fill(BLANK)
  const cause = new Uint32Array(bodies.count).fill(BLANK)
  const ruleLists: Uint32Array[] = [new Uint32Array(0)]
  const health = new Map<number, Health>()
  for (let id = 1; id < bodies.count; id++) {
    const found = readBody(bodies.get(id))
    exceptionOf[id] = exceptions.string(found.exception)
    cause[id] = causes.string(found.cause)
    ruleLists.push(Uint32Array.from(found.rules, (r) => rules.string(r)))
    if (found.health) health.set(id, found.health)
  }
  // An exception may also be named by the message, with only its frames below.
  const inMessage = new Uint32Array(messages.count)
  const exception = new Uint32Array(count)
  for (let i = 0; i < count; i++) {
    const m = at.message[i]
    let found = exceptionOf[at.body[i]]
    if (found === BLANK && at.body[i] !== 0) found = inMessage[m] ||= exceptions.string(readBody(messages.get(m, 300)).exception)
    exception[i] = found
  }

  const requestor = written('requestor')
  return {
    count,
    lines: parts.reduce((n, p) => n + p.lines, 0),
    files,
    bytes,
    time,
    kind,
    ...at,
    messages,
    bodies,
    health,
    columns: {
      level,
      node: derived(at.file, files.map((f) => f.node), (s) => s),
      tier: derived(at.file, files.map((f) => f.node), tierOf),
      file: derived(at.file, files.map((f) => f.name), (s) => s),
      exception: { strings: exceptions.strings, key: exception },
      cause: { strings: causes.strings, key: at.body, value: cause },
      rule: { strings: rules.strings, key: at.body, values: ruleLists },
      app: written('app'),
      logger: written('logger'),
      user: written('user'),
      requestor,
      requestorType: derived(requestor.key, requestor.strings, requestorType),
      thread: written('thread'),
      pegaThread: written('pegaThread'),
      tenant: written('tenant'),
      hash: written('hash'),
      host: ofContext('host'),
      ip: ofContext('ip'),
      service: ofContext('service'),
      request: ofContext('request'),
      connector: ofContext('connector'),
    },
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
