import { writeZip } from '#shared/core/zip.ts'
import { FIELDS, type FieldId } from './fields.ts'
import { type Log, valueOf } from './log.ts'
import { toShown, type Zones } from './zone.ts'

/** A cell of a CSV file. A spreadsheet would run a text that starts like a formula, so those get a quote in front. */
export function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** A time as the log writes it. */
export const stamp = (ms: number) => new Date(ms).toISOString().replace('T', ' ').replace('.', ',').slice(0, 23)

const PART = 5000 // entries turned into text at a time

/** Entries as a table, with every field and the lines below. Times are as they are shown. */
export function toCsv(log: Log, rows: Uint32Array, zones: Zones): Blob {
  const fields = FIELDS.filter((f) => f.id !== 'group')
  const columns = fields.map((f) => log.columns[f.id as Exclude<FieldId, 'group'>])
  const line = (cells: string[]) => cells.map(cell).join(',') + '\r\n'
  const parts: Blob[] = [new Blob(['\ufeff', line([zones.shown ? `Time (${zones.shown})` : 'Time', ...fields.map((f) => f.label), 'Line', 'Message', 'Lines below'])])] // the mark makes Excel read it as UTF-8
  for (let from = 0; from < rows.length; from += PART) {
    let text = ''
    for (const r of rows.subarray(from, from + PART)) {
      text += line([stamp(toShown(log.time[r], zones)), ...columns.map((c) => valueOf(c, r)), String(log.line[r]), log.messages.get(log.message[r]), log.bodies.get(log.body[r])])
    }
    parts.push(new Blob([text]))
  }
  return new Blob(parts, { type: 'text/csv' })
}

/** Entries as they are in the files. One file gives a log; more give a zip with a log for each, which opens here again. */
export async function toLogs(log: Log, rows: Uint32Array): Promise<{ blob: Blob; zip: boolean }> {
  const parts = new Map<number, Uint8Array<ArrayBuffer>[]>()
  const ends = new Map<number, number>()
  const starts = new Map<number, number>()
  const flush = (file: number) => {
    if (!parts.has(file)) parts.set(file, [])
    parts.get(file)!.push(log.bytes[file].subarray(starts.get(file)!, ends.get(file)!) as Uint8Array<ArrayBuffer>)
  }
  for (const r of rows) {
    const file = log.file[r]
    // Entries that follow each other in the file are copied as one piece.
    if (ends.get(file) !== log.start[r]) {
      if (ends.has(file)) flush(file)
      starts.set(file, log.start[r])
    }
    ends.set(file, log.end[r])
  }
  for (const file of ends.keys()) flush(file)
  const files = [...parts].map(([file, bytes]) => ({ name: log.files[file].name.replace(/\.gz$/i, ''), blob: new Blob(bytes) }))
  return files.length > 1 ? { blob: await writeZip(files), zip: true } : { blob: new Blob([files[0]?.blob ?? ''], { type: 'text/plain' }), zip: false }
}
