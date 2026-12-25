import { checkCopy } from '#shared/core/copying.ts'
import { writeZip } from '#shared/core/zip.ts'
import type { Log } from './log.ts'
import { readAgain, type Source } from './open.ts'

/** Entries as they are in the files. One file gives a text; more give a zip with a text for each. Both open here again, with the same nodes. */
export async function toLogs(log: Log, sources: Source[], rows: Uint32Array): Promise<{ blob: Blob; zip: boolean }> {
  const files = await readEntries(log, sources, rows)
  if (files.length <= 1) return { blob: new Blob(files.map((f) => f.blob), { type: 'text/plain' }), zip: false }
  // As .txt, which opens everywhere with a double click.
  return { blob: await writeZip(files.map(({ name, blob }) => ({ name: name.replace(/\.gz$/i, '').replace(/\.(log|txt)$/i, '') + '.txt', blob }))), zip: true }
}

/** The same as one text to paste. Entries of several files are under the name of theirs, as lines do not name their node. */
export async function toText(log: Log, sources: Source[], rows: Uint32Array, max?: number): Promise<string> {
  checkCopy(rows.reduce((n, r) => n + log.end[r] - log.start[r], 0), max)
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
