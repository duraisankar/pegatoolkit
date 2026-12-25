import { checkCopy } from '#shared/core/copying.ts'
import { readStore, sliceStore } from '#shared/core/packed.ts'
import { release } from '#shared/core/release.ts'
import { type Mode, rowOf, scopeOf } from './filter.ts'
import type { Trace } from './trace.ts'

/** The line number shown for an event. */
export const lineOf = (t: Trace, i: number) => t.line[i] || i + 1

/** The event with this line number, or -1. */
export function eventAtLine(t: Trace, line: number): number {
  for (let i = 0; i < t.count; i++) if (lineOf(t, i) === line) return i
  return -1
}

/** The lowest and highest line number. */
export function lineRange(t: Trace): [number, number] {
  let [first, last] = [Infinity, 0]
  for (let i = 0; i < t.count; i++) {
    const line = lineOf(t, i)
    if (line < first) first = line
    if (line > last) last = line
  }
  return [first, last]
}

/** What contains a tree row, down to the row itself: "A --> B[Step-2]", as Pega-TracerViewer writes it. */
export function pathText(t: Trace, row: number): string {
  const out: string[] = []
  for (let p = row; p >= 0; p = t.parent[p]) {
    const cell = (id: 'name' | 'eventName' | 'type' | 'step') => t.strings[t.text[id][p]]
    const step = cell('step')
    out.unshift((cell('name') || cell('eventName') || cell('type')) + (step ? `[Step-${step}]` : ''))
  }
  return out.join(' --> ')
}

/** Marks the events that a view lists. A tree row stands for a begin and its end. */
export function listedEvents(t: Trace, mode: Mode, keep: Uint8Array | null, scope: Uint8Array | null): Uint8Array {
  const marks = new Uint8Array(t.count)
  for (let i = 0; i < t.count; i++) {
    const row = rowOf(t, mode, i)
    if ((!keep || keep[row]) && (!scope || scope[row])) marks[i] = 1
  }
  return marks
}

/** The marked events as a trace of their own, in file order. */
export async function toTrace(t: Trace, marks: Uint8Array): Promise<Blob> {
  const events = await cut(t, marks)
  return new Blob([`<?xml version="1.0" encoding="${t.encoding}"?>\n<tracelog>\n`, ...events, '</tracelog>\n'], { type: 'application/xml' })
}

/** A tree row and all it contains as a trace of its own. */
export const extract = (t: Trace, row: number) => toTrace(t, scopeOf(t, row))

/** The marked events as XML to paste. It does not name an encoding, as text on the clipboard has none. */
export async function toXml(t: Trace, marks: Uint8Array, max?: number): Promise<string> {
  checkCopy(t.length.reduce((n, length, i) => (marks[i] ? n + length : n), 0), max)
  const bytes = await new Blob(await cut(t, marks)).arrayBuffer()
  return `<tracelog>\n${new TextDecoder(t.encoding).decode(bytes)}</tracelog>\n`
}

/** The most that is read at a time to pick events from. */
const WINDOW = 4 << 20

/** The marked events, each stretch of them with a line break after it. */
async function cut(t: Trace, marks: Uint8Array): Promise<Blob[]> {
  // Worked out before anything is read, as the index is released when the trace is closed.
  const at: number[] = [] // the start and the end of each stretch
  for (let i = 0; i < t.count; i++) {
    if (!marks[i]) continue
    const from = t.offset[i]
    while (i + 1 < t.count && marks[i + 1]) i++
    at.push(from, t.offset[i] + t.length[i])
  }
  const { store } = t
  const out: Blob[] = []
  for (let k = 0; k < at.length; ) {
    // Stretches near each other are read at once: a search can leave very many, and each read of a packed trace unpacks 1 MB or more.
    let next = k + 2
    while (next < at.length && at[next + 1] - at[k] <= WINDOW) next += 2
    if (next === k + 2) out.push(...(await sliceStore(store, at[k], at[k + 1])), new Blob(['\n']))
    else {
      const bytes = await readStore(store, at[k], at[next - 1])
      const parts: BlobPart[] = []
      for (let s = k; s < next; s += 2) parts.push(bytes.subarray(at[s] - at[k], at[s + 1] - at[k]), '\n')
      out.push(new Blob(parts))
      release(bytes)
    }
    k = next
  }
  return out
}
