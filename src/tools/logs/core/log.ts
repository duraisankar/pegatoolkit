import { EMPTY_ID, grow, Interner } from '#shared/core/interner.ts'
import { type FieldId, kindOf, KINDS } from './fields.ts'
import { type Health, readBody, readContext, requestorType, tierOf } from './meaning.ts'
import { Texts } from './texts.ts'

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
const PER_ENTRY = ['start', 'end', 'line', 'message', 'body', 'file'] as const
type PerEntry = Record<(typeof PER_ENTRY)[number], Uint32Array>

/** Takes entries from a format, file by file, and puts them together. */
export class LogWriter {
  #files: LogFile[] = []
  #bytes: Uint8Array[] = []
  #count = 0
  #lines = 0
  #size = 1 << 12
  #time = new Float64Array(this.#size)
  #at = Object.fromEntries(PER_ENTRY.map((k) => [k, new Uint32Array(this.#size)])) as PerEntry
  #keys = Object.fromEntries(WRITTEN.map((k) => [k, new Uint32Array(this.#size)])) as Record<Written, Uint32Array>
  #values = Object.fromEntries(WRITTEN.map((k) => [k, new Interner()])) as Record<Written, Interner>
  #messages = new Texts(this.#bytes)
  #bodies = new Texts(this.#bytes)
  // Of the file being read.
  #file = -1
  #buf: Uint8Array = new Uint8Array(0)
  #first = 0
  #folded = false
  /** The line after the last entry. */
  #next = 1

  get count() {
    return this.#count
  }

  /** Starts a file. The format's `parse` comes next, then `closeFile`. */
  openFile(name: string, node: string, bytes: Uint8Array) {
    this.#file = this.#files.length
    this.#files.push({ name, node, size: bytes.length, entries: 0 })
    this.#bytes.push(bytes)
    this.#buf = bytes
    this.#first = this.#count
  }
  closeFile() {
    this.#files[this.#file].entries = this.#count - this.#first
    this.#lines += this.#next - 1
    // Entries without a time go with the one after them.
    for (let i = this.#count - 1, next = 0; i >= this.#first; i--) {
      if (Number.isNaN(this.#time[i])) this.#time[i] = next
      else next = this.#time[i]
    }
  }

  /** Starts an entry at a byte and line of the file. */
  begin(start: number, line: number, time: number) {
    const row = this.#count++
    if (row === this.#size) this.#grow()
    this.#time[row] = time
    this.#at.file[row] = this.#file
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
    this.#at.message[this.#count - 1] = this.#messages.add(this.#file, from, to)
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
      this.#at.body[row] = this.#bodies.add(this.#file, below, next)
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
    if (before < this.#first) return false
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

  finish(): Log {
    const count = this.#count
    const order = timeOrder(this.#time, count)
    const sorted = (a: Uint32Array) => {
      if (!order) return a.slice(0, count)
      const out = new Uint32Array(count)
      for (let i = 0; i < count; i++) out[i] = a[order[i]]
      return out
    }
    let time = this.#time.slice(0, count)
    if (order) {
      time = new Float64Array(count)
      for (let i = 0; i < count; i++) time[i] = this.#time[order[i]]
    }
    const at = Object.fromEntries(PER_ENTRY.map((k) => [k, sorted(this.#at[k])])) as PerEntry
    const written = (id: Written): Column => ({ strings: this.#values[id].strings, key: sorted(this.#keys[id]) })

    /** A field that follows from each different value of something else. */
    const derived = (key: Uint32Array, from: readonly string[], read: (s: string) => string): Column => {
      const out = new Interner()
      return { strings: out.strings, key, value: Uint32Array.from(from, (s) => out.string(read(s))) }
    }
    const names = this.#files.map((f) => f.name)
    const nodes = this.#files.map((f) => f.node)
    const context = written('context')
    const contexts = context.strings.map(readContext)
    const ofContext = (id: 'host' | 'ip' | 'service' | 'request' | 'connector'): Column => {
      const out = new Interner()
      return { strings: out.strings, key: context.key, value: Uint32Array.from(contexts, (c) => out.string(c[id])) }
    }

    const level = written('level')
    const kinds = Uint8Array.from(level.strings, (s) => KINDS.indexOf(kindOf(s)))
    const kind = new Uint8Array(count)
    for (let i = 0; i < count; i++) kind[i] = kinds[level.key[i]]

    // What stack traces say, worked out once for each different one.
    const [exceptions, causes, rules] = [new Interner(), new Interner(), new Interner()]
    const exceptionOf = new Uint32Array(this.#bodies.count).fill(BLANK)
    const cause = new Uint32Array(this.#bodies.count).fill(BLANK)
    const ruleLists: Uint32Array[] = [new Uint32Array(0)]
    const health = new Map<number, Health>()
    for (let id = 1; id < this.#bodies.count; id++) {
      const found = readBody(this.#bodies.get(id))
      exceptionOf[id] = exceptions.string(found.exception)
      cause[id] = causes.string(found.cause)
      ruleLists.push(Uint32Array.from(found.rules, (r) => rules.string(r)))
      if (found.health) health.set(id, found.health)
    }
    // An exception may also be named by the message, with only its frames below.
    const inMessage = new Uint32Array(this.#messages.count)
    const exception = new Uint32Array(count)
    for (let i = 0; i < count; i++) {
      const m = at.message[i]
      let found = exceptionOf[at.body[i]]
      if (found === BLANK && at.body[i] !== 0) found = inMessage[m] ||= exceptions.string(readBody(this.#messages.get(m, 300)).exception)
      exception[i] = found
    }

    const requestor = written('requestor')
    return {
      count,
      lines: this.#lines,
      files: this.#files,
      bytes: this.#bytes,
      time,
      kind,
      ...at,
      messages: this.#messages,
      bodies: this.#bodies,
      health,
      columns: {
        level,
        node: derived(at.file, nodes, (s) => s),
        tier: derived(at.file, nodes, tierOf),
        file: derived(at.file, names, (s) => s),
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
