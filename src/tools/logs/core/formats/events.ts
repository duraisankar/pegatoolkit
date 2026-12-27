/** A security event log as Pega writes it outside Pega Cloud: an event on each line, as JSON, without a time before it. */
import { readEvent, writeEvent } from '../data.ts'
import type { LogWriter } from '../writer.ts'
import type { LogFormat } from './format.ts'

const [NEWLINE, RETURN] = [10, 13]

function parse(b: Uint8Array, out: LogWriter) {
  let { line } = out
  for (let i = 0, next; i < b.length; i = next + 1, line++) {
    next = b.indexOf(NEWLINE, i)
    if (next < 0) next = b.length
    const end = b[next - 1] === RETURN ? next - 1 : next
    if (end <= i) continue
    const event = readEvent(b, i, end)
    out.begin(i, line, event?.time ?? NaN)
    if (event) writeEvent(event, i, end, out)
    else out.message(i, end)
    const after = Math.min(next + 1, b.length)
    out.end(after, after, line + 1)
  }
}

export const events: LogFormat = {
  id: 'events',
  label: 'security events',
  matches(sample) {
    const end = sample.indexOf(NEWLINE)
    return readEvent(sample, 0, end < 0 ? sample.length : sample[end - 1] === RETURN ? end - 1 : end) !== null
  },
  cut: (b) => b.lastIndexOf(NEWLINE) + 1,
  parse,
}
