/**
 * PegaRULES.log as Pega's own log layout writes it:
 *
 *   2026-01-05 09:00:00,123 [thread] [Pega thread] [tenant] [app:version] (logger) LEVEL context requestor user - message
 *
 * followed by any number of lines without a time, such as a stack trace. Names
 * are padded to a fixed width, and cut on the left when longer. The level is
 * padded on the right, to five characters. Context, requestor and user may each
 * be empty, but their spaces stay.
 */
import type { LogWriter } from '../writer.ts'
import type { LogFormat } from './format.ts'

const [NEWLINE, RETURN, SPACE, DASH, COLON, OPEN, CLOSE, PAREN, PAREN_END] = [10, 13, 32, 45, 58, 91, 93, 40, 41]
const STAMP = 23 // characters in the time
const BRACKETS = ['thread', 'pegaThread', 'tenant', 'app'] as const

/** Pega logs this right after an exception. It is kept as a field of that entry. */
const HASH = new TextEncoder().encode('The EXCEPTION-HASH generated for this exception is: ')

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
  function field(id: (typeof BRACKETS)[number] | 'logger', from: number, to: number) {
    while (from < to && b[from] === SPACE) from++
    while (to > from && b[to - 1] === SPACE) to--
    out.set(id, from, to)
  }
  /** Where `a`, a space and `c` come next, or -1. */
  function gap(a: number, c: number, from: number, end: number): number {
    for (let i = from; i + 2 < end; i++) if (b[i] === a && b[i + 1] === SPACE && b[i + 2] === c) return i
    return -1
  }
  const space = (from: number, end: number) => {
    while (from < end && b[from] !== SPACE) from++
    return from
  }

  const starts = (text: Uint8Array, at: number) => text.every((c, k) => b[at + k] === c)

  /** Reads the line after its time. False when it is laid out in another way. */
  function rest(from: number, end: number): boolean {
    let p = from + 1
    if (b[p] !== OPEN) return false
    // A thread name may hold brackets itself, so a field ends where the next one starts.
    const ends: number[] = []
    for (let k = 0; k < BRACKETS.length; k++) {
      const stop = gap(CLOSE, k < BRACKETS.length - 1 ? OPEN : PAREN, p + 1, end)
      if (stop < 0) return false
      ends.push(p + 1, stop)
      p = stop + 2
    }
    let close = p + 1
    while (close < end && !(b[close] === PAREN_END && b[close + 1] === SPACE)) close++
    if (close >= end) return false
    for (let k = 0; k < BRACKETS.length; k++) field(BRACKETS[k], ends[k * 2], ends[k * 2 + 1])
    field('logger', p + 1, close)

    const level = close + 2
    p = space(level, end)
    out.set('level', level, p)
    // INFO and WARN are padded to five characters. That space is not an empty context.
    let context = p + 1
    while (context < level + 6 && b[context] === SPACE) context++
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
    out.set('requestor', requestor, user - 1)
    out.set('user', user, dash - 1)
    const message = Math.min(dash + 2, end)
    if (starts(HASH, message) && out.fold('hash', message + HASH.length, end)) return true
    out.message(message, end)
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
  label: 'PegaRULES log',
  matches(sample) {
    // Any line with a time and then a bracket. The first lines may be the end of an older entry.
    for (let i = 0; i >= 0 && i < sample.length; ) {
      if (stamped(sample, i) && sample[i + STAMP] === SPACE && sample[i + STAMP + 1] === OPEN) return true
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
