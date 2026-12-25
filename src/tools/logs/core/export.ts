import { FileError, writeZip } from '#shared/core/zip.ts'
import { FIELDS, type FieldId } from './fields.ts'
import { type Log, valueOf } from './log.ts'
import { readAgain, type Source } from './open.ts'
import { stamp, toShown, type Zones } from './zone.ts'

/** A cell of a CSV file. A spreadsheet would run a text that starts like a formula, so those get a quote in front. */
export function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

const PART = 5000 // entries turned into text at a time

/** Entries as a table, with every field and the lines below. Times are as they are shown. */
export async function toCsv(log: Log, rows: Uint32Array, zones: Zones): Promise<Blob> {
  const fields = FIELDS.filter((f) => f.id !== 'group')
  const columns = fields.map((f) => log.columns[f.id as Exclude<FieldId, 'group'>])
  const line = (cells: string[]) => cells.map(cell).join(',') + '\r\n'
  const parts: Blob[] = [new Blob(['\ufeff', line([zones.shown ? `Time (${zones.shown})` : 'Time', ...fields.map((f) => f.label), 'Line', 'Message', 'Lines below'])])] // the mark makes Excel read it as UTF-8
  for (let from = 0; from < rows.length; from += PART) {
    let text = ''
    const some = rows.subarray(from, from + PART)
    const messages = await log.messages.read(some.map((r) => log.message[r]))
    const bodies = await log.bodies.read(some.map((r) => log.body[r]))
    some.forEach((r, i) => {
      text += line([stamp(toShown(log.time[r], zones)), ...columns.map((c) => valueOf(c, r)), String(log.line[r]), messages[i], bodies[i]])
    })
    parts.push(new Blob([text]))
  }
  return new Blob(parts, { type: 'text/csv' })
}

/** Entries as they are in the files. One file gives a text; more give a zip with a text for each. Both open here again, with the same nodes. */
export async function toLogs(log: Log, sources: Source[], rows: Uint32Array): Promise<{ blob: Blob; zip: boolean }> {
  const files = await readEntries(log, sources, rows)
  if (files.length <= 1) return { blob: new Blob(files.map((f) => f.blob), { type: 'text/plain' }), zip: false }
  // As .txt, which opens everywhere with a double click.
  return { blob: await writeZip(files.map(({ name, blob }) => ({ name: name.replace(/\.gz$/i, '').replace(/\.(log|txt)$/i, '') + '.txt', blob }))), zip: true }
}

/** More would freeze the page it is pasted into, and is far more than an AI assistant reads. */
const MAX_COPY = 10e6

/** The same as one text to paste. Entries of several files are under the name of theirs, as lines do not name their node. */
export async function toText(log: Log, sources: Source[], rows: Uint32Array, max = MAX_COPY): Promise<string> {
  const size = rows.reduce((n, r) => n + log.end[r] - log.start[r], 0)
  if (size > max) throw new FileError(`This is ${(size / 1e6).toFixed(1)} MB of text, and up to ${max / 1e6} MB can be copied. Narrow the search, or export a text file instead.`)
  const texts = await Promise.all((await readEntries(log, sources, rows)).map(async ({ name, blob }) => ({ name, text: (await blob.text()).trimEnd() })))
  return texts.length <= 1 ? (texts[0]?.text ?? '') : texts.map(({ name, text }) => `==> ${name} <==\n${text}`).join('\n\n')
}

/** Entries as they are in the files, which are read again for this. */
async function readEntries(log: Log, sources: Source[], rows: Uint32Array): Promise<{ name: string; blob: Blob }[]> {
  const stretches = new Map<number, Stretch[]>()
  for (const r of rows) {
    const file = log.file[r]
    if (!stretches.has(file)) stretches.set(file, [])
    const of = stretches.get(file)!
    const last = of.at(-1)
    // Entries that follow each other in the file are copied as one piece.
    if (last?.end === log.start[r]) last.end = log.end[r]
    else of.push({ start: log.start[r], end: log.end[r], parts: [] })
  }
  const files: { name: string; blob: Blob }[] = []
  for (const [file, of] of stretches) {
    await fill(of, sources[file])
    files.push({ name: log.files[file].name, blob: new Blob(of.flatMap((s) => s.parts)) })
  }
  return files
}

/** A stretch of a file, and its bytes. */
interface Stretch {
  start: number
  end: number
  parts: Uint8Array<ArrayBuffer>[]
}
async function fill(stretches: Stretch[], source: Source) {
  // By place in the file, as entries are in time order.
  const waiting = stretches.toSorted((a, b) => a.start - b.start)
  let at = 0
  let k = 0
  for await (const chunk of readAgain(source)) {
    const to = at + chunk.length
    for (; k < waiting.length && waiting[k].start < to; k++) {
      const { start, end, parts } = waiting[k]
      parts.push(chunk.slice(Math.max(0, start - at), end - at))
      if (end > to) break // the rest is in the next chunk
    }
    if (k === waiting.length) return
    at = to
  }
  // Without this, a file that got shorter would be saved with parts missing.
  if (k < waiting.length) throw new DOMException('The file changed.', 'NotReadableError')
}
