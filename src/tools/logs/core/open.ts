/** Opens logs: files, or zips and gzips with any number of them. */
import { grow } from '#shared/core/interner.ts'
import { release } from '#shared/core/release.ts'
import { type Entry, FileError, inflate, listEntries, packedEntry, readBlob } from '#shared/core/zip.ts'
import { toUtf8 } from './encoding.ts'
import { FORMATS } from './formats/index.ts'
import { type Log, LogBuilder, Rows, type Whole } from './log.ts'
import { nodeOf } from './meaning.ts'
import { isTwin, leaveOutShared, type Shared } from './overlap.ts'
import { type Batch, LogWriter } from './writer.ts'

/** What is kept of each entry is held in memory. */
const MAX = 2 ** 30
const TOO_BIG = 'These logs are over 1 GB unzipped, which is more than the viewer can hold. Open fewer files at a time.'
/** Not a FileError itself, as those skip one file and go on with the next. */
class TooBig extends Error {
  override name = 'FileError'
}
const SAMPLE = 1 << 20

export interface Skipped {
  name: string
  why: string
}
export interface Input {
  name: string
  blob: Blob
}
/** What one reader reads: a file that was opened, or with `entry` that file in the zip. */
export interface Job extends Input {
  entry?: Entry
}
/** Where a log was read from, to read it again: which of the logs in a job. */
export interface Source {
  job: Job
  nth: number
}
export interface Opened {
  log: Log
  /** By file of the log. */
  sources: Source[]
  skipped: Skipped[]
  /** Files that had some of the same entries, which are in the log once. */
  shared: Shared[]
}
/** What a reader tells of a job, in order. A file that is skipped may have had entries before. */
export type Piece = { read: number; entries: Batch } | { whole: Omit<Whole, 'rows'>; nth: number } | { skipped: Skipped }
/** Reads jobs one at a time. */
export interface Reader {
  read(job: Job): AsyncGenerator<Piece>
  close?(): void
}

type Chunks = AsyncGenerator<Uint8Array<ArrayBuffer>>
interface Found {
  name: string
  chunks: Chunks
}

async function* gunzip(file: Blob): Chunks {
  const reader = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  try {
    for (let r; !(r = await reader.read()).done; ) {
      yield r.value
      release(r.value)
    }
  } catch (e) {
    if (e instanceof TypeError) throw new FileError('It is damaged and could not be unpacked.')
    throw e
  } finally {
    reader.cancel().catch(() => {})
  }
}

/** Puts back a chunk that was read to see what a file is. */
async function* prepend(first: Uint8Array<ArrayBuffer>, rest: Chunks): Chunks {
  yield first
  yield* rest
}

/** Finds the plain files in a file, looking inside zips and gzips. */
async function* unpack(name: string, chunks: Chunks, skip: (s: Skipped) => void, depth: number): AsyncGenerator<Found> {
  const { value: first, done } = await chunks.next()
  if (done) return skip({ name, why: 'It is empty.' })
  const all = prepend(first, chunks)
  const zip = isZip(first)
  const gzip = first[0] === 0x1f && first[1] === 0x8b
  if (!zip && !gzip) return yield { name, chunks: toUtf8(all, first.slice(0, 2)) }
  if (depth > 2) return skip({ name, why: 'It is a zip inside a zip inside a zip. Unzip it first.' })
  const parts: Blob[] = []
  for await (const chunk of all) parts.push(new Blob([chunk]))
  yield* unpackBlob(name, new Blob(parts), skip, depth + 1)
}

const isZip = (magic: Uint8Array) => magic[0] === 0x50 && magic[1] === 0x4b && (magic[2] === 3 || magic[2] === 5)
const magicOf = async (blob: Blob) => new Uint8Array(await blob.slice(0, 4).arrayBuffer())

/** The files in a zip, without what systems add to it. */
const entriesOf = async (zip: Blob) => (await listEntries(zip)).filter((e) => !e.name.endsWith('/') && !/(^|\/)(__MACOSX\/|\.)/.test(e.name))

async function* unpackEntry(zip: Blob, entry: Entry, skip: (s: Skipped) => void, depth: number): AsyncGenerator<Found> {
  yield* guard(entry.name, skip, async function* () {
    const packed = await packedEntry(zip, entry)
    yield* unpack(entry.name, entry.method === 0 ? readBlob(packed) : inflate(packed, entry.size), skip, depth)
  })
}
async function* unpackBlob(name: string, blob: Blob, skip: (s: Skipped) => void, depth: number): AsyncGenerator<Found> {
  yield* guard(name, skip, async function* () {
    const magic = await magicOf(blob)
    if (magic[0] === 0x1f && magic[1] === 0x8b) yield* unpack(name, gunzip(blob), skip, depth + 1)
    else if (!isZip(magic)) yield* unpack(name, readBlob(blob), skip, depth)
    else for (const entry of await entriesOf(blob)) yield* unpackEntry(blob, entry, skip, depth)
  })
}
const filesIn = ({ name, blob, entry }: Job, skip: (s: Skipped) => void) => (entry ? unpackEntry(blob, entry, skip, 0) : unpackBlob(name, blob, skip, 0))

/** One bad file does not keep the others from opening. */
async function* guard(name: string, skip: (s: Skipped) => void, files: () => AsyncGenerator<Found>): AsyncGenerator<Found> {
  try {
    yield* files()
  } catch (e) {
    if (!(e instanceof FileError)) throw e
    skip({ name, why: e.message })
  }
}

/** Bytes of a file in memory while it is read. Longer entries get more. */
const WINDOW = 1 << 20

/** Reads one log, or nothing when it is not one. Returns whether it is. */
async function* readLog(chunks: Chunks, out: LogWriter): AsyncGenerator<Piece, boolean> {
  let format
  let window = new Uint8Array(WINDOW)
  let used = 0
  out.startFile()
  /** Reads the entries up to here, and moves what follows to the start. */
  function parse(upTo: number, ended: boolean): Piece {
    out.read(window.subarray(0, upTo), format!.parse)
    window.copyWithin(0, upTo, used)
    used -= upTo
    return { read: upTo, entries: out.take(ended) }
  }
  for await (const chunk of chunks) {
    format ??= FORMATS.find((f) => f.matches(chunk.subarray(0, SAMPLE)))
    if (!format) return false
    for (let at = 0; at < chunk.length; ) {
      if (used === window.length) {
        const upTo = format.cut(window)
        if (upTo > 0) yield parse(upTo, false)
        else window = grow(window, used * 2)
      }
      const take = Math.min(window.length - used, chunk.length - at)
      window.set(chunk.subarray(at, at + take), used)
      used += take
      at += take
    }
  }
  yield parse(used, true)
  release(window)
  return true
}

/** Reads the logs in a job. */
async function* readJob(job: Job, out: LogWriter): AsyncGenerator<Piece> {
  const skipped: Skipped[] = []
  let nth = 0
  for await (const { name, chunks } of filesIn(job, (s) => void skipped.push(s))) {
    try {
      if (yield* readLog(chunks, out)) yield { whole: { name, node: nodeOf(name), size: out.from, lines: out.line - 1 }, nth }
      else skipped.push({ name, why: `It is not a kind of log this viewer knows (${FORMATS.map((f) => f.label).join(', ')}).` })
    } catch (e) {
      if (!(e instanceof FileError)) throw e
      skipped.push({ name, why: e.message })
    }
    nth++
    for (const s of skipped.splice(0)) yield { skipped: s }
  }
  for (const s of skipped) yield { skipped: s }
}
/** A reader that works right here. */
export function reader(): Reader {
  const out = new LogWriter()
  let open = true
  return {
    read: (job) => readJob(job, out),
    close() {
      if (open) out.release()
      open = false
    },
  }
}

const sizeOf = ({ blob, entry }: Job) => entry?.size ?? blob.size

/** `readersFor` gives as many readers as should work at once on jobs of these sizes. */
export async function openLogs(
  files: Input[],
  { onProgress, readersFor = () => [reader()], max = MAX }: { onProgress?: (read: number, entries: number) => void; readersFor?: (sizes: number[]) => Reader[]; max?: number } = {},
): Promise<Opened> {
  // By job, so that the log is the same whichever reader is first.
  const jobs: Job[] = []
  const found: { files: Whole[]; sources: Source[]; skipped: Skipped[] }[] = []
  const add = (job: Job, skipped: Skipped[] = []) => {
    jobs.push(job)
    found.push({ files: [], sources: [], skipped })
  }
  for (const { name, blob } of files) {
    try {
      if (isZip(await magicOf(blob))) for (const entry of await entriesOf(blob)) add({ name, blob, entry })
      else add({ name, blob })
    } catch (e) {
      if (!(e instanceof FileError)) throw e
      add({ name, blob }, [{ name, why: e.message }])
    }
  }

  const builder = new LogBuilder()
  let total = 0
  let entries = 0
  async function readAll(reader: Reader, waiting: number[]) {
    const take = builder.from()
    for (let i; (i = waiting.pop()) !== undefined; ) {
      const { files, sources, skipped } = found[i]
      let rows = new Rows()
      for await (const piece of reader.read(jobs[i])) {
        if ('entries' in piece) {
          total += piece.read
          entries += piece.entries.time.length
          if (total > max) throw new TooBig(TOO_BIG)
          await take(piece.entries, rows)
          onProgress?.(total, entries)
          continue
        }
        if ('whole' in piece) {
          files.push({ ...piece.whole, rows })
          sources.push({ job: jobs[i], nth: piece.nth })
        } else skipped.push(piece.skipped)
        rows = new Rows()
      }
    }
    reader.close?.()
  }
  // The largest first, so that no reader is left with one at the end.
  const waiting = jobs.map((_, i) => i).filter((i) => found[i].skipped.length === 0).sort((a, b) => sizeOf(jobs[a]) - sizeOf(jobs[b]) || b - a) // prettier-ignore
  const readers = readersFor(waiting.map((i) => sizeOf(jobs[i])))
  try {
    await Promise.all(readers.map((r) => readAll(r, waiting)))
  } finally {
    for (const r of readers) r.close?.()
  }

  const skipped = found.flatMap((f) => f.skipped)
  let whole: Whole[] = []
  let sources: Source[] = []
  for (const f of found) {
    f.files.forEach((file, i) => {
      // Listed twice, every count would be wrong.
      const twin = whole.find((w) => isTwin(w, file))
      if (twin) return file.rows.release(), void skipped.push({ name: file.name, why: `It is the same as ${twin.name}, which is open.` })
      whole.push(file)
      sources.push(f.sources[i])
    })
  }
  const had = whole.map((f) => f.rows.count)
  const all = await leaveOutShared(whole, (file, from, to) => bytesOf(sources[file], from, to))
  // A file with nothing left would be in the list for no reason.
  const left = whole.map((f, i) => f.rows.count > 0 || had[i] === 0)
  const lost = new Set(whole.filter((_, i) => !left[i]))
  for (const { name, rows } of lost) {
    const others = all.filter((s) => !s.unsure).flatMap((s) => (s.other === name ? [s.kept] : s.kept === name ? [s.other] : []))
    rows.release()
    skipped.push({ name, why: `All its entries are in ${[...new Set(others)].join(' and ')}, which ${others.length > 1 ? 'are' : 'is'} open.` })
  }
  const names = new Set([...lost].map((f) => f.name))
  const shared = all.filter((s) => !names.has(s.kept) && !names.has(s.other))
  ;[whole, sources] = [whole.filter((_, i) => left[i]), sources.filter((_, i) => left[i])]
  if (!whole.some((f) => f.rows.count > 0)) throw new FileError(explain(skipped))
  return { log: await builder.finish(whole), sources, skipped, shared }
}

/** The bytes of a log that is open, from the file it came from. */
export async function* readAgain({ job, nth }: Source): Chunks {
  let n = 0
  for await (const { chunks } of filesIn(job, () => {})) if (n++ === nth) return yield* chunks
}

/** A stretch of an open log. */
async function bytesOf(source: Source, from: number, to: number): Promise<Uint8Array> {
  const out = new Uint8Array(to - from)
  let at = 0
  for await (const chunk of readAgain(source)) {
    const [start, end] = [Math.max(from, at), Math.min(to, at + chunk.length)]
    if (start < end) out.set(chunk.subarray(start - at, end - at), start - from)
    at += chunk.length
    if (at >= to) break
  }
  return out
}

function explain(skipped: Skipped[]): string {
  if (skipped.length === 0) return 'There is no log in this file.'
  const [{ name, why }] = skipped
  return skipped.length === 1 ? `${name} can't be opened. ${why}` : `None of the ${skipped.length} files is a log that can be opened. ${name}: ${why}`
}
