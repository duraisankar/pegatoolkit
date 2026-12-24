/** Opens logs: files, or zips and gzips with any number of them. */
import { CHUNK, FileError, inflate, listEntries, packedEntry, readBlob } from '#shared/core/zip.ts'
import { FORMATS } from './formats/index.ts'
import { type Log, LogWriter } from './log.ts'
import { nodeOf } from './meaning.ts'

/** Everything is held in memory. */
const MAX = 2 ** 30
const TOO_BIG = 'These logs are over 1 GB unzipped, which is more than the viewer can hold. Open fewer files at a time.'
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
  const zip = first[0] === 0x50 && first[1] === 0x4b && (first[2] === 3 || first[2] === 5)
  const gzip = first[0] === 0x1f && first[1] === 0x8b
  if (!zip && !gzip) return yield { name, size, chunks: all }
  if (depth > 2) return skip({ name, why: 'It is a zip inside a zip inside a zip. Unzip it first.' })
  const parts: Blob[] = []
  for await (const chunk of all) parts.push(new Blob([chunk]))
  yield* unpackBlob(name, new Blob(parts), skip, depth + 1)
}

async function* unpackBlob(name: string, blob: Blob, skip: (s: Skipped) => void, depth: number): AsyncGenerator<Found> {
  const magic = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    return yield* guard(name, skip, () => unpack(name, 0, gunzip(blob), skip, depth + 1))
  }
  if (magic[0] !== 0x50 || magic[1] !== 0x4b || (magic[2] !== 3 && magic[2] !== 5)) {
    return yield* unpack(name, blob.size, readBlob(blob), skip, depth)
  }
  for (const entry of await listEntries(blob)) {
    if (entry.name.endsWith('/') || /(^|\/)(__MACOSX\/|\.)/.test(entry.name)) continue
    yield* guard(entry.name, skip, async function* () {
      const packed = await packedEntry(blob, entry)
      yield* unpack(entry.name, entry.size, entry.method === 0 ? readBlob(packed) : inflate(packed, entry.size), skip, depth)
    })
  }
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
async function read({ size, chunks }: Found, room: number, onRead: (bytes: number) => void) {
  let format
  let all = new Uint8Array(size)
  let used = 0
  for await (const chunk of chunks) {
    if (used === 0) {
      format = FORMATS.find((f) => f.matches(chunk.subarray(0, SAMPLE)))
      if (!format) return null
    }
    if (used + chunk.length > room) throw new RangeError(TOO_BIG)
    if (used + chunk.length > all.length) {
      const bigger = new Uint8Array(Math.max(used + chunk.length, all.length * 2, CHUNK))
      bigger.set(all.subarray(0, used))
      all = bigger
    }
    all.set(chunk, used)
    used += chunk.length
    onRead(chunk.length)
  }
  return format ? { format, bytes: all.length === used ? all : all.slice(0, used) } : null
}

export async function openLogs(files: Input[], onProgress?: (file: string, read: number, entries: number) => void): Promise<Opened> {
  const out = new LogWriter()
  const skipped: Skipped[] = []
  const skip = (s: Skipped) => void skipped.push(s)
  let total = 0
  for (const { name, blob } of files) {
    for await (const found of guardAll(name, blob, skip, files.length > 1)) {
      let kept
      try {
        kept = await read(found, MAX - total, (n) => onProgress?.(found.name, (total += n), out.count))
      } catch (e) {
        if (e instanceof RangeError && e.message === TOO_BIG) throw new FileError(TOO_BIG)
        if (!(e instanceof FileError)) throw e
        skip({ name: found.name, why: e.message })
        continue
      }
      if (!kept) {
        skip({ name: found.name, why: `It is not a kind of log this viewer knows (${FORMATS.map((f) => f.label).join(', ')}).` })
        continue
      }
      out.openFile(found.name, nodeOf(found.name), kept.bytes)
      kept.format.parse(kept.bytes, out)
      out.closeFile()
      onProgress?.(found.name, total, out.count)
    }
  }
  if (out.count === 0) throw new FileError(explain(skipped))
  return { log: out.finish(), skipped }
}

function guardAll(name: string, blob: Blob, skip: (s: Skipped) => void, several: boolean) {
  const files = () => unpackBlob(name, blob, skip, 0)
  return several ? guard(name, skip, files) : files()
}

function explain(skipped: Skipped[]): string {
  if (skipped.length === 0) return 'There is no log in this file.'
  const [{ name, why }] = skipped
  return skipped.length === 1 ? `${name} can't be opened. ${why}` : `None of the ${skipped.length} files is a log that can be opened. ${name}: ${why}`
}
