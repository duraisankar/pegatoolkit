import { sliceStore } from '#shared/core/packed.ts'
import { scopeOf } from './filter.ts'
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

/**
 * A tree row and all it contains as a trace of its own, in file order. The
 * parts of a file on disk are not read until it is saved.
 */
export async function extract(t: Trace, row: number): Promise<Blob> {
  const inside = scopeOf(t, row)
  const parts: BlobPart[] = [`<?xml version="1.0" encoding="${t.encoding}"?>\n<tracelog>\n`]
  for (let i = row; i < t.count; i++) {
    if (!inside[i]) continue
    const from = i
    while (i + 1 < t.count && inside[i + 1]) i++
    parts.push(...(await sliceStore(t.store, t.offset[from], t.offset[i] + t.length[i])), '\n')
  }
  parts.push('</tracelog>\n')
  return new Blob(parts, { type: 'application/xml' })
}
