import { grow } from '#shared/core/interner.ts'
import { Flag, MESSAGE_TAGS } from './trace.ts'

/**
 * Streaming event scanner. Finds each top-level <TraceEvent> and the byte
 * range of the few fields the grid needs, in one forward pass.
 *
 * Broken XML is read as `eachValue` in properties.ts does, so that both know
 * the same pages: an end without its begin is left out, and a begin without
 * its end closes with what holds it. An event whose own end is missing ends
 * where the next one begins.
 */
const FIELDS = [
  'Sequence', 'DateTime', 'DxAPIInteractionId', 'DxAPIPathInfo', 'ThreadName', 'RequestorID', 'Interaction',
  'ActivityNumber', 'StepMethod', 'DBTSQLOperation', 'PrimaryPageName', 'StepPageName', 'DBTTableName',
  'StepNumber', 'mStepStatus', 'WhenStatus', 'DBTSize', 'EventType', 'EventName', 'Elapsed', 'EventKey',
  'InstanceName', 'InteractionBytes', 'InteractionQueryParam', 'AlertLabel', 'DBTNote', 'DBTHighLevelOp',
  'ActionTargetPageName', 'ActionSourcePageName', 'NodeName',
  // Nested under OptionalProperties:
  'optActivityNumber', 'ADPLoadPageName', 'BGTracerKey',
  // Attributes of TraceEvent:
  'inskey', 'keyname', 'rsname', 'rsvers',
] as const // prettier-ignore

export type Field = (typeof FIELDS)[number]
export const F = Object.fromEntries(FIELDS.map((f, i) => [f, i])) as Record<Field, number>
const DIRECT = F.optActivityNumber // fields below this index are direct children

const LT = 60, GT = 62, SLASH = 47, BANG = 33, QUERY = 63, DASH = 45, EQ = 61, DQ = 34, SQ = 39, LSQB = 91 // prettier-ignore

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const isSpace = (c: number) => c === 32 || c === 10 || c === 13 || c === 9
const isNameStart = (c: number) => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || c === 95 || c >= 128

const hashName = (b: Uint8Array, s: number, e: number) => {
  let h = e - s
  for (let i = s; i < e; i++) h = (Math.imul(h, 31) + b[i]) | 0
  return h
}

/** Exact-match table from tag name bytes to a number. */
function nameTable(entries: [string, number][]) {
  const map = new Map<number, { name: Uint8Array; value: number }>()
  for (const [s, value] of entries) {
    const name = ascii(s)
    map.set(hashName(name, 0, name.length), { name, value })
  }
  return (b: Uint8Array, s: number, e: number): number => {
    const hit = map.get(hashName(b, s, e))
    if (!hit || hit.name.length !== e - s) return -1
    for (let i = s; i < e; i++) if (b[i] !== hit.name[i - s]) return -1
    return hit.value
  }
}

const PRIMARY = 1000, OPTIONAL = 1001, PAGEDATA = 1002, MESSAGES = 1003, PARAM = 1004, LOCALS = 1005 // prettier-ignore
const directName = nameTable([
  ...FIELDS.slice(0, DIRECT).map((f, i): [string, number] => [f, i]),
  ['PrimaryPageContent', PRIMARY],
  ['ParameterPageContent', PARAM],
  ['LocalVariables', LOCALS],
  ['OptionalProperties', OPTIONAL],
])
const PAGE_FLAGS: Record<number, number> = { [PRIMARY]: Flag.primary, [PARAM]: Flag.param, [LOCALS]: Flag.locals }
const nestedName = nameTable([
  ['ActivityNumber', F.optActivityNumber],
  ['ADPLoadPageName', F.ADPLoadPageName],
  ['BGTracerKey', F.BGTracerKey],
  ['pagedata', PAGEDATA],
  ...MESSAGE_TAGS.map((tag): [string, number] => [tag, MESSAGES]),
])
const attrName = nameTable(FIELDS.slice(F.inskey).map((f, i): [string, number] => [f, F.inskey + i]))
const TRACE_EVENT = ascii('TraceEvent')

export interface RawEvent {
  buf: Uint8Array
  /** Absolute byte offset of the event in the file. */
  offset: number
  length: number
  /** start/end pairs into `buf`, indexed by F.*; start is -1 when absent. */
  at: Int32Array
  hasMessages: boolean
  /** Which pages it has, as Flag bits. */
  pages: number
  /** Whether its end is missing. */
  truncated: boolean
}

export class Scanner {
  #onEvent: (e: RawEvent) => void
  #buf = new Uint8Array(0)
  #len = 0
  #pos = 0
  #base = 0 // file offset of buf[0]
  #start = -1 // buf index of the open event
  /** Where the names of the open elements are: start and end pairs, from the start of the event. */
  #names = new Int32Array(64)
  #depth = 0
  /** A TraceEvent inside another element: its start, the end of its name and of its tag, from the start of the event. */
  #inner: [number, number, number] | null = null
  #open = -1 // field being captured
  #section = -1 // PRIMARY or OPTIONAL while inside one
  #paged = false // inside section > pagedata
  #at = new Int32Array(FIELDS.length * 2).fill(-1)
  #messages = false
  #pages = 0

  constructor(onEvent: (e: RawEvent) => void) {
    this.#onEvent = onEvent
  }

  push(chunk: Uint8Array) {
    // Keep only the open event (or unread tail), then append.
    const keep = this.#start >= 0 ? this.#start : this.#pos
    const kept = this.#len - keep
    const need = kept + chunk.length
    if (need > this.#buf.length) {
      const next = new Uint8Array(Math.max(need, this.#buf.length * 2))
      next.set(this.#buf.subarray(keep, this.#len))
      this.#buf = next
    } else if (keep > 0) {
      this.#buf.copyWithin(0, keep, this.#len)
    }
    if (keep > 0) {
      for (let i = 0; i < this.#at.length; i++) if (this.#at[i] >= 0) this.#at[i] -= keep
      if (this.#start >= 0) this.#start = 0
    }
    this.#buf.set(chunk, kept)
    this.#len = need
    this.#base += keep
    this.#pos -= keep
    this.#scan()
  }

  /** Reports a final event cut off by the end of the file. */
  finish() {
    if (this.#start >= 0) this.#emit(this.#len, true)
  }

  #emit(end: number, truncated: boolean) {
    this.#onEvent({
      buf: this.#buf,
      offset: this.#base + this.#start,
      length: end - this.#start,
      at: this.#at,
      hasMessages: this.#messages,
      pages: this.#pages,
      truncated,
    })
    this.#start = -1
  }

  #scan() {
    const b = this.#buf
    const len = this.#len
    let p = this.#pos

    for (;;) {
      while (p < len && b[p] !== LT) p++
      // Every exit leaves #pos on an unfinished tag, to retry with more bytes.
      this.#pos = p
      if (p + 1 >= len) return
      const c = b[p + 1]

      if (c === SLASH) {
        let q = p + 2
        while (q < len && b[q] !== GT && b[q] !== LT) q++
        if (q >= len) return
        if (b[q] === GT && this.#start >= 0) this.#endTag(p, q)
        p = b[q] === GT ? q + 1 : q
      } else if (isNameStart(c)) {
        let n = p + 2
        while (n < len && b[n] !== GT && b[n] !== SLASH && b[n] !== LT && !isSpace(b[n])) n++
        let q = n
        let quote = 0
        for (; q < len; q++) {
          const x = b[q]
          if (quote !== 0) {
            if (x === quote) quote = 0
          } else if (x === GT || x === LT) break
          else if ((x === DQ || x === SQ) && b[q - 1] === EQ) quote = x
        }
        if (q >= len) return
        if (b[q] === GT) this.#startTag(p, n, q)
        p = b[q] === GT ? q + 1 : q // another tag begins, so this was only text
      } else if (c === BANG) {
        // Need enough bytes to tell a comment or CDATA from other markup.
        if (p + 9 > len) return
        const comment = b[p + 2] === DASH && b[p + 3] === DASH
        const cdata = b[p + 2] === LSQB
        const close = comment ? DASH : 93
        let q = p + (comment ? 6 : cdata ? 11 : 2)
        if (comment || cdata) while (q < len && !(b[q] === GT && b[q - 1] === close && b[q - 2] === close)) q++
        else while (q < len && b[q] !== GT) q++
        if (q >= len) return
        p = q + 1
      } else if (c === QUERY) {
        let q = p + 2
        while (q < len && b[q] !== GT) q++
        if (q >= len) return
        p = q + 1
      } else {
        p++ // a stray "<" in text
      }
    }
  }

  #isTraceEvent(s: number, e: number): boolean {
    if (e - s !== TRACE_EVENT.length) return false
    const b = this.#buf
    for (let i = 0; i < TRACE_EVENT.length; i++) if (b[s + i] !== TRACE_EVENT[i]) return false
    return true
  }

  #begin(p: number, nameEnd: number, gt: number) {
    this.#start = p
    this.#depth = 0
    this.#inner = null
    this.#open = -1
    this.#section = -1
    this.#paged = false
    this.#messages = false
    this.#pages = 0
    this.#at.fill(-1)
    this.#attributes(nameEnd, gt)
    if (this.#buf[gt - 1] === SLASH) this.#emit(gt + 1, false)
    else this.#enter(p + 1, nameEnd)
  }

  /** Ends an event that lacks its end where the next one begins. */
  #cut(next: number) {
    let end = next
    while (isSpace(this.#buf[end - 1])) end--
    this.#emit(end, true)
  }

  #startTag(p: number, nameEnd: number, gt: number) {
    const b = this.#buf
    const selfClosing = b[gt - 1] === SLASH

    if (this.#start < 0) {
      if (this.#isTraceEvent(p + 1, nameEnd)) this.#begin(p, nameEnd, gt)
      return
    }
    if (this.#inner) {
      // A property can have this name, but only an event starts with its number.
      const [at, name, tag] = this.#inner.map((x) => x + this.#start)
      this.#inner = null
      if (directName(b, p + 1, nameEnd) === F.Sequence) {
        this.#cut(at)
        this.#begin(at, name, tag)
      }
    }
    if (this.#isTraceEvent(p + 1, nameEnd)) {
      // No element of an event has this name.
      if (this.#depth === 1) {
        this.#cut(p)
        this.#begin(p, nameEnd, gt)
        return
      }
      if (!selfClosing) this.#inner = [p - this.#start, nameEnd - this.#start, gt - this.#start]
    }

    const depth = this.#depth
    if (depth <= 3 && depth > 0) {
      let f = -1
      if (depth === 1) {
        f = directName(b, p + 1, nameEnd)
        if (f >= PRIMARY) {
          if (!selfClosing) {
            this.#pages |= PAGE_FLAGS[f] ?? 0
            if (f === PRIMARY || f === OPTIONAL) this.#section = f // the others hold no fields
          }
          f = -1
        }
      } else if (this.#section >= 0) {
        const n = nestedName(b, p + 1, nameEnd)
        if (depth === 2) {
          if (n === PAGEDATA) this.#paged = !selfClosing
          else if (n === F.optActivityNumber && this.#section === OPTIONAL) f = n
        } else if (this.#paged) {
          if (n === MESSAGES) {
            if (this.#section === PRIMARY) this.#messages = true
          } else if ((n === F.ADPLoadPageName || n === F.BGTracerKey) && this.#section === OPTIONAL) f = n
        }
      }
      if (f >= 0 && this.#at[f * 2] < 0) {
        this.#at[f * 2] = gt + 1
        this.#at[f * 2 + 1] = gt + 1
        if (!selfClosing) this.#open = f
      }
    }
    if (!selfClosing) this.#enter(p + 1, nameEnd)
  }

  #enter(from: number, to: number) {
    const at = this.#depth++ * 2
    if (at === this.#names.length) this.#names = grow(this.#names, at * 2)
    this.#names[at] = from - this.#start
    this.#names[at + 1] = to - this.#start
  }

  /** How many elements hold the innermost open one with a name, or -1 when none has it. */
  #levelOf(from: number, to: number): number {
    const b = this.#buf
    next: for (let level = this.#depth - 1; level >= 0; level--) {
      const at = this.#names[level * 2]
      if (this.#names[level * 2 + 1] - at !== to - from) continue
      for (let i = from, k = this.#start + at; i < to; i++, k++) if (b[i] !== b[k]) continue next
      return level
    }
    return -1
  }

  #endTag(p: number, gt: number) {
    this.#inner = null
    if (this.#open >= 0) {
      this.#at[this.#open * 2 + 1] = p
      this.#open = -1
    }
    let e = gt
    while (isSpace(this.#buf[e - 1])) e--
    const level = this.#levelOf(p + 2, e)
    if (level < 0) return
    this.#depth = level
    if (level <= 2) this.#paged = false
    if (level <= 1) this.#section = -1
    if (level === 0) this.#emit(gt + 1, false)
  }

  #attributes(from: number, gt: number) {
    const b = this.#buf
    let i = from
    while (i < gt) {
      while (i < gt && isSpace(b[i])) i++
      const s = i
      while (i < gt && b[i] !== EQ && !isSpace(b[i])) i++
      const e = i
      while (i < gt && b[i] !== DQ && b[i] !== SQ) i++
      const quote = b[i++]
      const v = i
      while (i < gt && b[i] !== quote) i++
      if (i >= gt) return
      const f = attrName(b, s, e)
      if (f >= 0) {
        this.#at[f * 2] = v
        this.#at[f * 2 + 1] = i
      }
      i++
    }
  }
}
