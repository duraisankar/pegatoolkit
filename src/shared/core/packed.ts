/**
 * Bytes held in memory deflated, in blocks that are unpacked one at a time.
 * Logs and traces repeat themselves so much that this takes a tenth of the
 * room or less, and the browser unpacks over 1 GB a second.
 */
import { release } from './release.ts'

/** Bytes in a block before packing. Smaller ones would pack slower, as each needs a stream whose memory is only freed later. Unpacking one takes less than a millisecond. */
export const BLOCK = 1 << 20

/** `take` gets what comes out, and has to release it. */
async function run(bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream, take: (part: Uint8Array<ArrayBuffer>) => void) {
  const writer = by.writable.getWriter()
  // What goes wrong here also fails the reads below.
  writer.write(bytes).catch(() => {})
  writer.close().catch(() => {})
  const reader = by.readable.getReader()
  for (let r; !(r = await reader.read()).done; ) take(r.value as Uint8Array<ArrayBuffer>)
}

export async function pack(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  await run(bytes, new CompressionStream('deflate-raw'), (part) => {
    parts.push(part)
    size += part.length
  })
  const out = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
    release(part)
  }
  return out
}

/** `size` is what it was before packing. */
export async function unpack(packed: Uint8Array<ArrayBuffer>, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(size)
  let at = 0
  await run(packed, new DecompressionStream('deflate-raw'), (part) => {
    out.set(part, at)
    at += part.length
    release(part)
  })
  return out
}

/** Bytes that can be read from any place: a file on disk, or a packed copy of what was in a zip. It can be sent to workers without a copy. */
export interface Store {
  size: number
  blob: Blob
  /** Where each block ends in `blob`, when that is packed. */
  ends: Float64Array<ArrayBuffer> | null
}
export const storeOf = (file: Blob): Store => ({ size: file.size, blob: file, ends: null })

export async function readStore({ size, blob, ends }: Store, from: number, to: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!ends) return new Uint8Array(await blob.slice(from, to).arrayBuffer())
  to = Math.min(to, size)
  const out = new Uint8Array(Math.max(0, to - from))
  if (out.length === 0) return out
  const [first, last] = [Math.floor(from / BLOCK), Math.floor((to - 1) / BLOCK)]
  const start = first > 0 ? ends[first - 1] : 0
  const packed = new Uint8Array(await blob.slice(start, ends[last]).arrayBuffer())
  for (let k = first; k <= last; k++) {
    const at = k * BLOCK
    const block = await unpack(packed.subarray((k > 0 ? ends[k - 1] : 0) - start, ends[k] - start), Math.min(BLOCK, size - at))
    out.set(block.subarray(Math.max(0, from - at), to - at), Math.max(0, at - from))
    release(block)
  }
  release(packed)
  return out
}

const PIECE = 4 << 20
/** A stretch as blobs, for a file to save. Of a file on disk nothing is read until then. */
export async function sliceStore(store: Store, from: number, to: number): Promise<Blob[]> {
  if (!store.ends) return [store.blob.slice(from, to)]
  const out: Blob[] = []
  for (let at = from; at < to; at += PIECE) {
    const bytes = await readStore(store, at, Math.min(to, at + PIECE))
    out.push(new Blob([bytes]))
    release(bytes)
  }
  return out
}

/** Makes a packed store from chunks of any size. */
export class StoreWriter {
  #block = new Uint8Array(BLOCK)
  #used = 0
  #size = 0
  #ends: number[] = []
  #parts: Blob[] = []

  async add(chunk: Uint8Array<ArrayBuffer>) {
    this.#size += chunk.length
    const packed: Uint8Array<ArrayBuffer>[] = []
    for (let at = 0; at < chunk.length; ) {
      const take = Math.min(BLOCK - this.#used, chunk.length - at)
      this.#block.set(chunk.subarray(at, at + take), this.#used)
      at += take
      this.#used += take
      if (this.#used === BLOCK) packed.push(await this.#pack())
    }
    this.#keep(packed)
  }
  async finish(): Promise<Store> {
    if (this.#used > 0) this.#keep([await this.#pack()])
    return { size: this.#size, blob: new Blob(this.#parts), ends: Float64Array.from(this.#ends) }
  }

  async #pack() {
    const packed = await pack(this.#block.subarray(0, this.#used))
    this.#used = 0
    this.#ends.push((this.#ends.at(-1) ?? 0) + packed.length)
    return packed
  }
  #keep(packed: Uint8Array<ArrayBuffer>[]) {
    if (packed.length) this.#parts.push(new Blob(packed))
    packed.forEach(release)
  }
}
