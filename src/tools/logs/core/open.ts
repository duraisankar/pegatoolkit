/** Opens logs: files, or zips and gzips with any number of them. */
import { CHUNK, type Entry, FileError, inflate, listEntries, packedEntry, readBlob } from '#shared/core/zip.ts'
import { FORMATS } from './formats/index.ts'
import { joinParts, type Log, LogWriter, type Part } from './log.ts'
import { nodeOf } from './meaning.ts'

/** Everything is held in memory. */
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
export interface Opened {
  log: Log
  skipped: Skipped[]
}
export interface Input {
  name: string
  blob: Blob
}
/** A file to read on its own. With `entry` it is that file in the zip. */
export interface Job extends Input {
  entry?: Entry
}
export interface Done {
  parts: Part[]
  skipped: Skipped[]
}
/** Reads one file at a time. `onRead` is told of each stretch that was read, and may throw to stop. */
export type Reader = (job: Job, onRead: (bytes: number) => void) => Promise<Done>
type Chunks = AsyncGenerator<Uint8Array<ArrayBuffer>>
interface Found {
  name: string
  /** The size once unpacked, or 0 when not known. */
  size: number
  chunks: Chunks
}

async function* gunzip(file: Blob): Chunks {
  const reader = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  try {
    for (let r; !(r = await reader.read()).done; ) yield r.value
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
async function* unpack(name: string, size: number, chunks: Chunks, skip: (s: Skipped) => void, depth = 0): AsyncGenerator<Found> {
  const { value: first, done } = await chunks.next()
  if (done) return skip({ name, why: 'It is empty.' })
  const all = prepend(first, chunks)
  const zip = isZip(first)
  const gzip = first[0] === 0x1f && first[1] === 0x8b
  if (!zip && !gzip) return yield { name, size, chunks: all }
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
    yield* unpack(entry.name, entry.size, entry.method === 0 ? readBlob(packed) : inflate(packed, entry.size), skip, depth)
  })
}

async function* unpackBlob(name: string, blob: Blob, skip: (s: Skipped) => void, depth: number): AsyncGenerator<Found> {
  const magic = await magicOf(blob)
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    return yield* guard(name, skip, () => unpack(name, 0, gunzip(blob), skip, depth + 1))
  }
  if (!isZip(magic)) return yield* unpack(name, blob.size, readBlob(blob), skip, depth)
  for (const entry of await entriesOf(blob)) yield* unpackEntry(blob, entry, skip, depth)
}

/** One bad file does not keep the others from opening. */
async function* guard(name: string, skip: (s: Skipped) => void, files: () => AsyncGenerator<Found>): AsyncGenerator<Found> {
  try {
    yield* files()
  } catch (e) {
    if (!(e instanceof FileError)) throw e
    skip({ name, why: e.message })
  }
}

/** Reads a file into one piece of memory, or returns null when it is not a log. */
async function read({ size, chunks }: Found, onRead: (bytes: number) => void) {
  let format
  let all = new Uint8Array(size)
  let used = 0
  for await (const chunk of chunks) {
    if (used === 0) {
      format = FORMATS.find((f) => f.matches(chunk.subarray(0, SAMPLE)))
      if (!format) return null
    }
    onRead(chunk.length)
    if (used + chunk.length > all.length) {
      const bigger = new Uint8Array(Math.max(used + chunk.length, all.length * 2, CHUNK))
      bigger.set(all.subarray(0, used))
      all = bigger
    }
    all.set(chunk, used)
    used += chunk.length
  }
  return format ? { format, bytes: all.length === used ? all : all.slice(0, used) } : null
}

/** Reads the logs in one file. */
export const readFile: Reader = async ({ name, blob, entry }, onRead) => {
  const parts: Part[] = []
  const skipped: Skipped[] = []
  const skip = (s: Skipped) => void skipped.push(s)
  const files = entry ? unpackEntry(blob, entry, skip, 0) : guard(name, skip, () => unpackBlob(name, blob, skip, 0))
  for await (const found of files) {
    try {
      const kept = await read(found, onRead)
      if (kept) {
        const out = new LogWriter(found.name, nodeOf(found.name), kept.bytes)
        kept.format.parse(kept.bytes, out)
        parts.push(out.finish())
      } else skip({ name: found.name, why: `It is not a kind of log this viewer knows (${FORMATS.map((f) => f.label).join(', ')}).` })
    } catch (e) {
      if (!(e instanceof FileError)) throw e
      skip({ name: found.name, why: e.message })
    }
  }
  return { parts, skipped }
}

const sizeOf = ({ blob, entry }: Job) => entry?.size ?? blob.size

/** `readersFor` gives as many readers as should work at once on files of these sizes. */
export async function openLogs(files: Input[], onProgress?: (read: number, entries: number) => void, readersFor: (sizes: number[]) => Reader[] = () => [readFile]): Promise<Opened> {
  const jobs: Job[] = []
  const done: Done[] = [] // by job
  for (const { name, blob } of files) {
    try {
      if (isZip(await magicOf(blob))) for (const entry of await entriesOf(blob)) jobs.push({ name, blob, entry })
      else jobs.push({ name, blob })
    } catch (e) {
      if (files.length === 1 || !(e instanceof FileError)) throw e
      done[jobs.length] = { parts: [], skipped: [{ name, why: e.message }] }
      jobs.push({ name, blob })
    }
  }

  let total = 0
  let entries = 0
  const onRead = (bytes: number) => {
    total += bytes
    if (total > MAX) throw new TooBig(TOO_BIG)
    onProgress?.(total, entries)
  }
  // The largest first, so that no reader is left with one at the end.
  const waiting = jobs.map((_, i) => i).filter((i) => !done[i]).sort((a, b) => sizeOf(jobs[a]) - sizeOf(jobs[b])) // prettier-ignore
  await Promise.all(
    readersFor(waiting.map((i) => sizeOf(jobs[i]))).map(async (read) => {
      for (let i; (i = waiting.pop()) !== undefined; ) {
        done[i] = await read(jobs[i], onRead)
        entries += done[i].parts.reduce((n, p) => n + p.time.length, 0)
        onProgress?.(total, entries)
      }
    }),
  )

  const skipped = done.flatMap((d) => d.skipped)
  const parts = done.flatMap((d) => d.parts)
  if (!parts.some((p) => p.time.length > 0)) throw new FileError(explain(skipped))
  return { log: joinParts(parts), skipped }
}

function explain(skipped: Skipped[]): string {
  if (skipped.length === 0) return 'There is no log in this file.'
  const [{ name, why }] = skipped
  return skipped.length === 1 ? `${name} can't be opened. ${why}` : `None of the ${skipped.length} files is a log that can be opened. ${name}: ${why}`
}
