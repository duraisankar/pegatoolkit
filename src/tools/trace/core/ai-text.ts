/**
 * Events as text for an AI assistant: first a table of all, made from the
 * index, then everything the file has of each. Nothing is left out. It is
 * shorter than the XML as names are written once, and as a page that is the
 * same as before is not written again.
 */
import { checkCopy } from '#shared/core/copying.ts'
import { readStore } from '#shared/core/packed.ts'
import { release } from '#shared/core/release.ts'
import { lineOf } from './extract.ts'
import { sourceOf, visibleRows } from './filter.ts'
import { PAGE_ELEMENTS } from './properties.ts'
import type { SearchInput } from './search.ts'
import { extentOf, spanOf } from './timeline.ts'
import { type Fields, toonText, writeItem } from './toon.ts'
import type { TextColumn, Trace } from './trace.ts'
import { type Node, readXml, valueOf } from './xml-values.ts'

const ABOUT =
  'A Pega Tracer file. events is an overview as a tree, from top to bottom, where a begin and its end are one row; end is the line of that end. ' +
  'depth is how deep an event is nested. at is when it began, counted from the start; total includes what it contains and own does not. All three are in seconds. ' +
  'data has all that the file holds of each event, begins and ends apart, by the same line numbers. A page that says "same as line N" is identical to that page in the data of line N.'

const NONE = 'null'
const seconds = (v: number) => (Number.isNaN(v) || v === -1 ? NONE : String(Number(v.toFixed(3))))

interface Column {
  id: string
  cell: (row: number) => string
  /** When it is no column: if all rows have the same, which is then said once, or if none has any. */
  unless?: 'same' | 'blank'
}

function columnsOf(t: Trace, start: number): Column[] {
  const written = new Map<number, string>() // most texts are on many events
  const text = (id: string, col: TextColumn, also?: TextColumn, unless: Column['unless'] = 'same'): Column => ({
    id,
    unless,
    cell(row) {
      const at = sourceOf(t, 'tree', row, col === 'status')
      const s = t.strings[t.text[col][at]] ? t.text[col][at] : also ? t.text[also][at] : 0
      if (!written.has(s)) written.set(s, t.strings[s] ? toonText(t.strings[s]) : NONE)
      return written.get(s)!
    },
  })
  const time = (id: 'elapsed' | 'own') => (row: number) => seconds(t[id][sourceOf(t, 'tree', row, true)])
  return [
    { id: 'line', cell: (row) => String(lineOf(t, row)) },
    { id: 'end', cell: (row) => (t.partner[row] > row ? String(lineOf(t, t.partner[row])) : NONE), unless: 'blank' },
    { id: 'depth', cell: (row) => String(t.depth[row]) },
    text('type', 'type', undefined, 'blank'),
    text('name', 'name', 'eventName', 'blank'),
    text('step', 'step'),
    text('method', 'stepMethod'),
    text('page', 'stepPage'),
    text('status', 'status'),
    { id: 'at', cell: (row) => seconds(((spanOf(t, row)?.[0] ?? NaN) - start) / 1000), unless: 'blank' },
    { id: 'total', cell: time('elapsed'), unless: 'blank' },
    { id: 'own', cell: time('own'), unless: 'blank' },
    text('ruleset', 'ruleset'),
    text('interaction', 'interaction'),
    text('thread', 'thread'),
    text('requestor', 'requestor'),
    text('dxId', 'dxId'),
    text('dxPath', 'dxPath'),
  ]
}

/** The first part: the marked events as a table. What is the same in all of them is said once, above them. */
export function overviewText(t: Trace, marks: Uint8Array): string {
  // In the order of the tree, so that the depth tells what contains an event, also when requestors take turns.
  const all = visibleRows(t, 'tree', new Uint8Array(t.count).fill(1), null)
  const rows = all.filter((row) => marks[row] || (t.partner[row] > row && marks[t.partner[row]]))
  const [start] = extentOf(t)
  const columns = columnsOf(t, start)
  const same = rows.length > 0 ? columns.filter((c) => c.unless && (c.unless === 'same' || c.cell(rows[0]) === NONE) && isSame(rows, c.cell)) : []
  const listed = columns.filter((c) => !same.includes(c))

  const lines = [`about: ${toonText(ABOUT)}`]
  if (start > 1) lines.push(`started: ${toonText(new Date(start).toISOString())}`)
  if (rows.length < all.length) lines.push(`rows_not_in_this_text: ${all.length - rows.length}`)
  const shared = same.map((c) => [c.id, c.cell(rows[0])]).filter(([, cell]) => cell !== NONE)
  if (shared.length > 0) lines.push('same_in_all_events:', ...shared.map(([id, cell]) => `  ${id}: ${cell}`))
  lines.push(`events[${rows.length}]{${listed.map((c) => c.id).join()}}:`)
  for (const row of rows) lines.push(`  ${listed.map((c) => c.cell(row)).join()}`)
  return lines.join('\n') + '\n'
}

function isSame(rows: Int32Array, cell: (row: number) => string): boolean {
  const first = cell(rows[0])
  return rows.every((row) => cell(row) === first)
}

/** Where the events to write are, for the worker. */
export interface DataInput extends SearchInput {
  line: Int32Array<ArrayBuffer>
}
export function dataInput(t: Trace, marks: Uint8Array): DataInput {
  const pick = <T extends Uint32Array | Int32Array>(from: T) => from.filter((_, i) => marks[i] === 1) as T
  const lines = Int32Array.from({ length: t.count }, (_, i) => lineOf(t, i))
  return { store: t.store, encoding: t.encoding, offset: pick(t.offset), length: pick(t.length), line: pick(lines) }
}

const BATCH = 2 << 20
const PAGES = new Map<string, string>(Object.values(PAGE_ELEMENTS).map((p) => [p.content, p.name]))
/** Shorter pages are no longer than a mention of the line that has them. */
const WORTH = 80

/** The second part: all data of these events. Of more than `max` characters it stops and says so. */
export async function dataText({ store, encoding, offset, length, line }: DataInput, max = Infinity): Promise<Blob> {
  const count = offset.length
  const decoder = new TextDecoder(encoding)
  /** The page of each name that was written last, and in which line. */
  const pages = new Map<string, { xml: string; line: number }>()
  const parts: Blob[] = [new Blob([`data[${count}]:\n`])]
  let size = 0
  for (let from = 0; from < count; ) {
    const start = offset[from]
    let to = from + 1
    while (to < count && offset[to] + length[to] - start <= BATCH) to++
    const bytes = await readStore(store, start, offset[to - 1] + length[to - 1])
    const lines: string[] = []
    for (let i = from; i < to; i++) {
      const at = offset[i] - start
      const xml = decoder.decode(bytes.subarray(at, at + length[i]))
      writeItem(lines, 1, eventFields(xml, line[i], pages))
    }
    release(bytes)
    const text = lines.join('\n') + '\n'
    size += text.length
    // The size of the whole is an estimate, as the rest is not read.
    if (size > max) checkCopy((size / to) * count, max)
    parts.push(new Blob([text]))
    from = to
  }
  return new Blob(parts, { type: 'text/plain' })
}

function eventFields(xml: string, line: number, pages: Map<string, { xml: string; line: number }>): Fields {
  const event = readXml(xml)
  const out: Fields = new Map([['line', String(line)]])
  if (!event) return out.set('text', xml)
  for (const kid of event.kids) {
    if (!PAGES.has(kid.tag) || kid.to - kid.from < WORTH) continue
    const name = event.kids.find((k) => k.tag === PAGES.get(kid.tag))?.text ?? ''
    const page = xml.slice(kid.from, kid.to)
    const before = pages.get(`${kid.tag} ${name}`)
    if (before?.xml === page) replace(kid, `same as line ${before.line}`)
    else pages.set(`${kid.tag} ${name}`, { xml: page, line })
  }
  const value = valueOf(event)
  if (!(value instanceof Map)) return out.set('text', value)
  for (const [key, v] of value) out.set(key === 'line' ? '@line' : key, v)
  return out
}

function replace(n: Node, text: string) {
  n.kids = n.attributes = []
  n.text = text
}
