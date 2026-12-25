/**
 * Reading zip files: what is inside, and each file's contents as chunks. A
 * chunk is gone once the next one is asked for, so copy what is kept of it.
 */
import { release } from './release.ts'

/** Bytes read at a time. Larger chunks are no faster, and take more memory. */
export const CHUNK = 2 << 20

/** A problem with the file itself, with a message meant for the user. */
export class FileError extends Error {
  override name = 'FileError'
}

export interface Entry {
  name: string
  method: number
  encrypted: boolean
  packed: number
  size: number
  header: number
}

const DAMAGED = 'This zip is damaged and could not be unpacked.'

/** The stored bytes of one file in a zip, which are deflated unless `method` is 0. */
export async function packedEntry(file: Blob, entry: Entry): Promise<Blob> {
  if (entry.encrypted) throw new FileError('This zip is password protected. Unzip it first, then open the file inside.')
  if (entry.method !== 0 && entry.method !== 8) {
    throw new FileError('This zip uses an unsupported compression method. Unzip it first, then open the file inside.')
  }
  // The local header repeats the name and extra field, with its own lengths.
  const local = await view(file, entry.header, 30)
  if (local.byteLength < 30) throw new FileError(DAMAGED)
  const start = entry.header + 30 + local.getUint16(26, true) + local.getUint16(28, true)
  return file.slice(start, start + entry.packed)
}

/** Unpacks deflated bytes into full chunks. A size other than the one given means damage. */
export async function* inflate(packed: Blob, size: number) {
  const reader = packed.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const buf = new Uint8Array(CHUNK)
  let used = 0
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > size) break
      for (let at = 0; at < value.length; ) {
        const take = Math.min(CHUNK - used, value.length - at)
        buf.set(value.subarray(at, at + take), used)
        used += take
        at += take
        if (used === CHUNK) {
          yield buf
          used = 0
        }
      }
      release(value)
    }
  } catch (e) {
    if (e instanceof TypeError) throw new FileError(DAMAGED)
    throw e
  } finally {
    reader.cancel().catch(() => {})
  }
  if (total !== size) throw new FileError(DAMAGED)
  if (used > 0) yield buf.subarray(0, used)
}

/** Reads one chunk ahead so disk and scanning overlap. */
export async function* readBlob(file: Blob) {
  const read = (at: number) => (at < file.size ? file.slice(at, at + CHUNK).arrayBuffer() : null)
  let next = read(0)
  for (let at = CHUNK; next; at += CHUNK) {
    const buf: ArrayBuffer = await next
    next = read(at)
    next?.catch(() => {}) // surfaced by the await above on the next turn
    const chunk = new Uint8Array(buf)
    yield chunk
    release(chunk)
  }
}

const view = async (file: Blob, at: number, len: number) => new DataView(await file.slice(at, at + len).arrayBuffer())

export async function listEntries(file: Blob): Promise<Entry[]> {
  const damaged = new FileError('This zip is damaged or incomplete.')
  // The end record is the last 22 bytes, plus a comment of up to 64 KB.
  const tailAt = Math.max(0, file.size - 22 - 0xffff)
  const tail = await view(file, tailAt, file.size - tailAt)
  let end = tail.byteLength - 22
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw damaged

  let count = tail.getUint16(end + 10, true)
  let size = tail.getUint32(end + 12, true)
  let at = tail.getUint32(end + 16, true)
  if (end >= 20 && tail.getUint32(end - 20, true) === 0x07064b50) {
    const z = await view(file, Number(tail.getBigUint64(end - 12, true)), 56)
    if (z.byteLength < 56 || z.getUint32(0, true) !== 0x06064b50) throw damaged
    count = Number(z.getBigUint64(32, true))
    size = Number(z.getBigUint64(40, true))
    at = Number(z.getBigUint64(48, true))
  }

  const dir = await view(file, at, size)
  const entries: Entry[] = []
  for (let p = 0, i = 0; i < count; i++) {
    if (p + 46 > dir.byteLength || dir.getUint32(p, true) !== 0x02014b50) throw damaged
    const nameLen = dir.getUint16(p + 28, true)
    const extraLen = dir.getUint16(p + 30, true)
    const e: Entry = {
      name: new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen)),
      encrypted: (dir.getUint16(p + 8, true) & 1) === 1,
      method: dir.getUint16(p + 10, true),
      packed: dir.getUint32(p + 20, true),
      size: dir.getUint32(p + 24, true),
      header: dir.getUint32(p + 42, true),
    }
    // Zip64 extra field: holds only the values that overflowed, in this order.
    for (let x = p + 46 + nameLen, stop = x + extraLen; x + 4 <= stop; x += 4 + dir.getUint16(x + 2, true)) {
      if (dir.getUint16(x, true) !== 1) continue
      let v = x + 4
      for (const k of ['size', 'packed', 'header'] as const) {
        if (e[k] === 0xffffffff) {
          e[k] = Number(dir.getBigUint64(v, true))
          v += 8
        }
      }
    }
    entries.push(e)
    p += 46 + nameLen + extraLen + dir.getUint16(p + 32, true)
  }
  return entries
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})
async function crc32(blob: Blob): Promise<number> {
  let c = 0xffffffff
  for await (const chunk of readBlob(blob)) for (let i = 0; i < chunk.length; i++) c = CRC[(c ^ chunk[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** Packs files into a zip. For less than 4 GB. */
export async function writeZip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const parts: BlobPart[] = []
  const directory: BlobPart[] = []
  let at = 0
  let length = 0
  for (const { name, blob } of files) {
    const label = new TextEncoder().encode(name)
    const packed = await new Response(blob.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob()
    const entry = new DataView(new ArrayBuffer(46))
    entry.setUint32(0, 0x02014b50, true)
    entry.setUint16(4, 20, true)
    // From here to the length of the extra field, both headers are the same.
    entry.setUint16(6, 20, true)
    entry.setUint16(8, 0x800, true) // the name is UTF-8
    entry.setUint16(10, 8, true)
    entry.setUint32(12, 0x00210000, true) // 1980-01-01, the earliest there is
    entry.setUint32(16, await crc32(blob), true)
    entry.setUint32(20, packed.size, true)
    entry.setUint32(24, blob.size, true)
    entry.setUint16(28, label.length, true)
    entry.setUint32(42, at, true)
    parts.push(new Uint8Array([0x50, 0x4b, 3, 4]), entry.buffer.slice(6, 32), label, packed)
    directory.push(entry.buffer, label)
    at += 30 + label.length + packed.size
    length += 46 + label.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, length, true)
  end.setUint32(16, at, true)
  return new Blob([...parts, ...directory, end], { type: 'application/zip' })
}
