/**
 * The logs that Pega writes with its own log layout, such as PegaRULES.log:
 *
 *   2026-01-05 09:00:00,123 [thread] [Pega thread] [tenant] [app:version] (logger) LEVEL context requestor user - message
 *
 * followed by any number of lines without a time, such as a stack trace. Names
 * are padded to a fixed width, and cut on the left when longer. The level is
 * padded on the right, to five characters. Context, requestor and user may each
 * be empty, but their spaces stay.
 *
 * Pega Cloud writes all logs like this. Elsewhere some have less:
 *
 *   PegaCLUSTER    no Pega thread
 *   PegaBIX        no Pega thread and no requestor
 *   PegaDATAFLOW   nothing in brackets, and nothing between the level and the dash
 *   alerts         only the alert, which starts with a time itself
 */
import { isAlert, readEvent, writeAlert, writeEvent } from '../data.ts'
import { HASHED } from '../meaning.ts'
import type { LogWriter } from '../writer.ts'
import type { LogFormat } from './format.ts'

const [NEWLINE, RETURN, SPACE, DASH, COLON, OPEN, CLOSE, PAREN, PAREN_END] = [10, 13, 32, 45, 58, 91, 93, 40, 41]
const STAMP = 23 // characters in the time
type Name = 'thread' | 'pegaThread' | 'tenant' | 'app'
const BRACKETS: Name[] = ['thread', 'pegaThread', 'tenant', 'app']
/** What is in the brackets, by how many there are. */
const LAYOUTS: Record<number, Name[]> = { 0: [], 3: ['thread', 'tenant', 'app'], 4: BRACKETS }
const WIDTHS = [20, 10] // of names in brackets

const HASH = new TextEncoder().encode(HASHED)

const digit = (b: number) => b >= 48 && b <= 57

/** Whether a line that starts here starts an entry. */
function stamped(b: Uint8Array, i: number): boolean {
  return (
    digit(b[i]) && b[i + 4] === DASH && b[i + 7] === DASH && b[i + 10] === SPACE && b[i + 13] === COLON && b[i + 16] === COLON &&
    (b[i + 19] === 44 || b[i + 19] === 46) && digit(b[i + 1]) && digit(b[i + 5]) && digit(b[i + 11]) && digit(b[i + 22])
  ) // prettier-ignore
}

const two = (b: Uint8Array, i: number) => (b[i] - 48) * 10 + b[i + 1] - 48

function parse(b: Uint8Array, out: LogWriter) {
  let day = -1 // the date read last, as a number, and when it began
  let midnight = 0
  function time(i: number): number {
    const d = (two(b, i) * 100 + two(b, i + 2)) * 10000 + two(b, i + 5) * 100 + two(b, i + 8)
    if (d !== day) {
      day = d
      midnight = Date.UTC(Math.floor(d / 10000), (Math.floor(d / 100) % 100) - 1, d % 100)
    }
    return midnight + ((two(b, i + 11) * 60 + two(b, i + 14)) * 60 + two(b, i + 17)) * 1000 + (b[i + 20] - 48) * 100 + two(b, i + 21)
  }
  /** Sets a field from a stretch of the line, without its padding. */
  function field(id: Name | 'logger', from: number, to: number) {
    while (from < to && b[from] === SPACE) from++
    while (to > from && b[to - 1] === SPACE) to--
    out.set(id, from, to)
  }
  /** Whether a bracket closes here, and another or the logger follows. */
  const closes = (i: number) => b[i] === CLOSE && b[i + 1] === SPACE && (b[i + 2] === OPEN || b[i + 2] === PAREN)
  /** Where the bracket that was opened before `from` closes, or -1. A name may hold brackets itself, so its usual widths are tried first. */
  function closing(from: number, end: number): number {
    for (const width of WIDTHS) if (from + width + 2 < end && closes(from + width)) return from + width
    for (let i = from; i + 2 < end; i++) if (closes(i)) return i
    return -1
  }
  const space = (from: number, end: number) => {
    while (from < end && b[from] !== SPACE) from++
    return from
  }

  const starts = (text: Uint8Array, at: number) => text.every((c, k) => b[at + k] === c)

  /** Reads the line after its time. False when it is laid out in another way. */
  function rest(from: number, end: number): boolean {
    if (isAlert(b, from)) {
      writeAlert(b, from - STAMP, end, out, true)
      return true
    }
    let p = from + 1
    const ends: number[] = []
    while (b[p] === OPEN) {
      const stop = closing(p + 1, end)
      if (stop < 0) return false
      ends.push(p + 1, stop)
      p = stop + 2
    }
    // More than four when correlation IDs are logged too. They stay with the application, after them.
    if (ends.length > 8) ends.splice(7, ends.length - 8)
    const names = LAYOUTS[ends.length / 2]
    if (!names || b[p] !== PAREN) return false
    let close = p + 1
    while (close < end && !(b[close] === PAREN_END && b[close + 1] === SPACE)) close++
    if (close >= end) return false
    names.forEach((name, k) => field(name, ends[k * 2], ends[k * 2 + 1]))
    field('logger', p + 1, close)

    const level = close + 2
    p = space(level, end)
    out.set('level', level, p)
    // INFO and WARN are padded to five characters. That space is not an empty context.
    let context = p + 1
    while (context < level + 6 && b[context] === SPACE) context++
    if (b[context] === DASH && b[context + 1] === SPACE) return said(context + 2, end)
    const requestor = space(context, end) + 1
    const user = space(requestor, end) + 1
    // The user ends at the dash before the message, and may hold spaces.
    let dash = user
    while (dash < end && !(b[dash] === DASH && b[dash - 1] === SPACE && (b[dash + 1] === SPACE || dash + 1 >= end))) dash++
    if (dash >= end) {
      out.message(Math.min(context, end), end)
      return true
    }
    out.context(context, requestor - 1)
    if (dash === user) out.set('user', requestor, user - 1) // there is no requestor
    else {
      out.set('requestor', requestor, user - 1)
      out.set('user', user, dash - 1)
    }
    return said(Math.min(dash + 2, end), end)
  }
  /** Whether nothing is below a line that ends here. */
  function isAlone(end: number): boolean {
    while (b[end] === NEWLINE || b[end] === RETURN) end++
    return end >= b.length || stamped(b, end)
  }
  /** Reads the message. */
  function said(from: number, end: number): true {
    if (starts(HASH, from) && isAlone(end) && out.fold('hash', from + HASH.length, end)) return true
    if (stamped(b, from) && isAlert(b, from + STAMP)) writeAlert(b, from, end, out)
    else {
      const event = readEvent(b, from, end)
      if (event) writeEvent(event, from, end, out)
      else out.message(from, end)
    }
    return true
  }

  const size = b.length
  let line = out.line
  let i = b[0] === 0xef && b[1] === 0xbb ? 3 : 0 // byte order mark
  /** Where the lines below the current entry start, or -1 outside an entry. */
  let below = -1
  while (i < size) {
    let next = b.indexOf(NEWLINE, i)
    if (next < 0) next = size
    if (stamped(b, i)) {
      if (below >= 0) out.end(below, i, line)
      const end = b[next - 1] === RETURN ? next - 1 : next
      out.begin(i, line, time(i))
      if (!rest(i + STAMP, end)) out.message(i + STAMP + 1, end)
      below = next + 1
    } else if (below < 0) {
      // The file starts inside an entry, as one does after a log was rolled over.
      out.begin(i, line, NaN)
      out.message(i, b[next - 1] === RETURN ? next - 1 : next)
      below = next + 1
    }
    i = next + 1
    line++
  }
  if (below >= 0) out.end(Math.min(below, size), size, line)
}

export const pegarules: LogFormat = {
  id: 'pegarules',
  label: 'PegaRULES and other Pega logs',
  matches(sample) {
    // Any line with a time, and then a bracket or an alert. The first lines may be the end of an older entry.
    for (let i = 0; i >= 0 && i < sample.length; ) {
      if (stamped(sample, i) && ((sample[i + STAMP] === SPACE && (sample[i + STAMP + 1] === OPEN || sample[i + STAMP + 1] === PAREN)) || isAlert(sample, i + STAMP))) return true
      const next = sample.indexOf(NEWLINE, i)
      i = next < 0 ? -1 : next + 1
    }
    return false
  },
  cut(b) {
    for (let i = b.lastIndexOf(NEWLINE); i > 0; i = b.lastIndexOf(NEWLINE, i - 1)) if (stamped(b, i + 1)) return i + 1
    return 0
  },
  parse,
}
