import { EMPTY_ID, grow, IdList, type Ids, Interner } from '#shared/core/interner.ts'
import { release } from '#shared/core/release.ts'
import { isId, readBody, readContext } from './meaning.ts'
import { type NewTexts, TextFinder } from './texts.ts'

const BLANK = EMPTY_ID
const IN_LINE = ['level', 'thread', 'pegaThread', 'tenant', 'app', 'logger', 'requestor', 'user', 'hash'] as const
const IN_CONTEXT = ['host', 'ip', 'service', 'connector'] as const
/** What is written of an entry: values, of which many entries have the same, and numbers. All rules in a stack trace are one value, a line for each. */
export const VALUES = [...IN_LINE, ...IN_CONTEXT, 'request', 'exception', 'cause', 'rules'] as const
export const NUMBERS = ['start', 'end', 'line', 'below'] as const
export const TEXTS = ['message', 'body'] as const
export const LISTS = [...VALUES, ...NUMBERS, ...TEXTS] as const

export const record = <K extends string, V>(keys: readonly K[], value: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, value(k)])) as Record<K, V>

/** Some entries of a file, with the values and texts that this writer did not hand on before. Ids are its own. */
export interface Batch {
  time: Float64Array<ArrayBuffer>
  ids: Record<(typeof LISTS)[number], Ids>
  values: Record<(typeof VALUES)[number], string[]>
  texts: Record<(typeof TEXTS)[number], NewTexts>
}

const BAR = 124
const CONTEXT = 1 << 12 // bytes of a context that are read
const NAMED = 300 // bytes of a message in which an exception is looked for

/** Takes entries from a format, a stretch of a file at a time, and hands them on in batches. */
export class LogWriter {
  /** Where the next stretch starts in its file, and on which line. */
  from = 0
  line = 1
  #count = 0
  #buf = new Uint8Array(0)
  #time = new Float64Array(1 << 12)
  #ids = record(LISTS, () => new IdList())
  #values = record(VALUES, () => new Interner())
  /** How many values were handed on. Two are always there. */
  #given = record(VALUES, () => 2)
  #texts = record(TEXTS, () => new TextFinder())
  /** By stack trace, what follows from it. */
  #inBody = [{ exception: BLANK, cause: BLANK, rules: BLANK, below: 0 }]
  /** Contexts without the ID of the request, which most repeat, and the values that follow from them. */
  #contexts = new Interner()
  #context = new Uint8Array(CONTEXT)
  #inContext: number[][] = []
  #folded = false
  /** Where the last message is. */
  #said: [from: number, to: number] = [0, 0]

  startFile() {
    this.#count = this.from = 0
    this.line = 1
    this.#folded = false
  }
  /** Reads a stretch, which starts with an entry. */
  read(bytes: Uint8Array<ArrayBuffer>, parse: (bytes: Uint8Array, out: LogWriter) => void) {
    this.#buf = bytes
    parse(bytes, this)
    this.from += bytes.length
  }
  /** Hands on the entries. Unless the file ends, the last one stays, as what follows may be folded into it. */
  take(ended: boolean): Batch {
    const count = Math.max(0, this.#count - (ended ? 0 : 1))
    const time = this.#time.slice(0, count)
    this.#time[0] = this.#time[count]
    this.#count -= count
    return {
      time,
      ids: record(LISTS, (k) => this.#ids[k].take(count)),
      values: record(VALUES, (k) => {
        const { strings } = this.#values[k]
        const from = this.#given[k]
        this.#given[k] = strings.length
        return strings.slice(from)
      }),
      texts: record(TEXTS, (k) => this.#texts[k].take()),
    }
  }

  /** Gives back its memory. Nothing can be read after. */
  release() {
    for (const k of LISTS) this.#ids[k].release()
    for (const k of VALUES) this.#values[k].finish()
    for (const k of TEXTS) this.#texts[k].release()
    this.#contexts.finish()
    release(this.#time)
  }

  /** Starts an entry at a byte of the stretch and a line of the file. */
  begin(start: number, line: number, time: number) {
    const row = this.#count++
    if (row === this.#time.length) this.#time = grow(this.#time, row * 2)
    this.#time[row] = time
    for (const k of VALUES) this.#ids[k].set(row, BLANK)
    this.#ids.start.set(row, this.from + start)
    this.#ids.end.set(row, 0)
    this.#ids.line.set(row, line)
    for (const k of ['below', 'message', 'body'] as const) this.#ids[k].set(row, 0)
  }
  /** Sets a field to a stretch of the file. */
  set(id: (typeof IN_LINE)[number] | 'request', from: number, to: number) {
    this.#ids[id].set(this.#count - 1, this.#values[id].bytes(this.#buf, from, to))
  }
  /** Sets the fields that are in the context. */
  context(from: number, to: number) {
    to = Math.min(to, from + CONTEXT)
    const b = this.#buf
    let used = 0
    for (let i = from, part = from, kept = 0; i <= to; i++) {
      if (i < to && b[i] !== BAR) {
        this.#context[used++] = b[i]
        continue
      }
      if (isId(b, part, i)) {
        this.set('request', part, i)
        used = kept
      }
      if (i < to) this.#context[used++] = BAR
      part = i + 1
      kept = used
    }
    const id = this.#contexts.bytes(this.#context, 0, used)
    if (!this.#inContext[id]) {
      const read = readContext(this.#contexts.strings[id])
      this.#inContext[id] = IN_CONTEXT.map((k) => this.#values[k].string(read[k]))
    }
    IN_CONTEXT.forEach((k, i) => this.#ids[k].set(this.#count - 1, this.#inContext[id][i]))
  }
  message(from: number, to: number) {
    this.#said = [from, to]
    this.#ids.message.set(this.#count - 1, this.#texts.message.add(this.#buf, from, to))
  }
  /** Ends the entry. The lines below it are from `below` up to `next`, where the next entry starts, on `line`. */
  end(below: number, next: number, line: number) {
    const row = this.#count - 1
    this.line = line
    this.#ids.end.set(row, this.from + next)
    if (this.#folded) {
      this.#folded = false
      return
    }
    const b = this.#buf
    while (next > below && (b[next - 1] === 10 || b[next - 1] === 13)) next--
    const body = this.#texts.body.add(b, below, next)
    if (body === 0) return
    const valueOf = (id: 'exception' | 'cause' | 'rules', s: string) => this.#values[id].string(s)
    if (body === this.#inBody.length) {
      const { exception, cause, rules } = readBody(this.#text(below, next))
      let lines = 1
      for (let i = below; i < next; i++) if (b[i] === 10) lines++
      this.#inBody.push({ exception: valueOf('exception', exception), cause: valueOf('cause', cause), rules: valueOf('rules', rules.join('\n')), below: lines })
    }
    const found = this.#inBody[body]
    // An exception may also be named by the message, with only its frames below.
    const [from, to] = this.#said
    const exception = found.exception !== BLANK ? found.exception : valueOf('exception', readBody(this.#text(from, Math.min(to, from + NAMED))).exception)
    this.#ids.body.set(row, body)
    this.#ids.below.set(row, found.below)
    this.#ids.rules.set(row, found.rules)
    this.#ids.cause.set(row, found.cause)
    this.#ids.exception.set(row, exception)
  }
  #decoder = new TextDecoder()
  #text = (from: number, to: number) => this.#decoder.decode(this.#buf.subarray(from, Math.max(from, to)))

  /**
   * Makes the current entry part of the one before it, when that has the same
   * thread and logger, and keeps a stretch of it as a field there. False when
   * it has to stay an entry.
   */
  fold(id: (typeof IN_LINE)[number], from: number, to: number): boolean {
    const row = this.#count - 1
    if (row === 0) return false
    for (const k of ['thread', 'logger'] as const) if (this.#ids[k].get(row) !== this.#ids[k].get(row - 1)) return false
    this.#count--
    this.set(id, from, to)
    this.#folded = true
    return true
  }
}
