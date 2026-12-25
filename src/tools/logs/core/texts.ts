import { grow } from '#shared/core/interner.ts'
import { BLOCK, pack, unpack } from '#shared/core/packed.ts'
import { release } from '#shared/core/release.ts'

/** Gives each different text an id, by 64 bits of hash. The texts themselves are not kept, so they can't be compared. */
class Hashes {
  /** Text 0 is the empty one. */
  count = 1
  a = new Int32Array(1 << 10)
  b = new Int32Array(1 << 10)
  #table = new Int32Array(1 << 11)

  /** It is a new one when `count` went up. */
  idOf(a: number, b: number): number {
    const slot = this.#slot(a, b)
    if (this.#table[slot] !== 0) return this.#table[slot]
    const id = (this.#table[slot] = this.count++)
    if (id === this.a.length) {
      this.a = grow(this.a, id * 2)
      this.b = grow(this.b, id * 2)
    }
    this.a[id] = a
    this.b[id] = b
    if (this.count * 2 > this.#table.length) {
      const { length } = this.#table
      release(this.#table)
      this.#table = new Int32Array(length * 2)
      for (let k = 1; k < this.count; k++) this.#table[this.#slot(this.a[k], this.b[k])] = k
    }
    return id
  }
  /** The place in the table of a text with these hashes, or the free one for it. */
  #slot(a: number, b: number): number {
    const mask = this.#table.length - 1
    let slot = a & mask
    for (let id; (id = this.#table[slot]) !== 0 && !(this.a[id] === a && this.b[id] === b); ) slot = (slot + 1) & mask
    return slot
  }
  release() {
    for (const list of [this.a, this.b, this.#table]) release(list)
  }
}

/** Texts one after another, each with a zero after it, where each ends, and their hashes. */
export interface NewTexts {
  bytes: Uint8Array<ArrayBuffer>
  ends: Uint32Array<ArrayBuffer>
  a: Int32Array<ArrayBuffer>
  b: Int32Array<ArrayBuffer>
}

/** Tells the texts of files apart while they are read, and hands on each one it did not see before. */
export class TextFinder {
  #seen = new Hashes()
  #bytes = new Uint8Array(BLOCK)
  #used = 0
  #ends: number[] = []

  get count() {
    return this.#seen.count
  }
  add(buf: Uint8Array, start: number, end: number): number {
    if (end <= start) return 0
    let a = end - start
    let b = 0x9dc5811c ^ a
    let i = start
    for (; i + 4 <= end; i += 4) {
      const word = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24)
      a = Math.imul(a ^ word, 0x9e3779b1)
      a = (a << 13) | (a >>> 19)
      b = Math.imul(b + word, 0x85ebca6b)
      b = (b << 17) | (b >>> 15)
    }
    for (; i < end; i++) {
      a = Math.imul(a ^ buf[i], 0x01000193)
      b = Math.imul(b + buf[i] + 1, 0xc2b2ae35)
    }
    a ^= a >>> 15

    const { count } = this.#seen
    const id = this.#seen.idOf(a, b)
    if (id < count) return id
    const at = this.#used
    this.#used += end - start + 1
    if (this.#used > this.#bytes.length) this.#bytes = grow(this.#bytes, this.#used * 2)
    this.#bytes.set(buf.subarray(start, end), at)
    this.#bytes[this.#used - 1] = 0
    // Zero ends a text, so it can't be inside one.
    for (let z; (z = this.#bytes.indexOf(0, at)) < this.#used - 1; ) this.#bytes[z] = 32
    this.#ends.push(this.#used)
    return id
  }
  /** Those that are new since the last time, in the order of their ids. */
  take(): NewTexts {
    const from = this.count - this.#ends.length
    const out = { bytes: this.#bytes.slice(0, this.#used), ends: Uint32Array.from(this.#ends), a: this.#seen.a.slice(from, this.count), b: this.#seen.b.slice(from, this.count) }
    this.#used = 0
    this.#ends = []
    return out
  }
  release() {
    this.#seen.release()
    release(this.#bytes)
  }
}

/** Texts one after another, each with a zero after it, and packed. */
interface Block {
  packed: Uint8Array<ArrayBuffer>
  /** Bytes before packing. */
  size: number
  /** Its first text, and the one after its last. */
  first: number
  next: number
}

/**
 * Stores each different text once, by id. Most of a log is the same stack
 * traces again, so this keeps little of it, and searching these is far less
 * work than searching the files. Reading unpacks one block at a time, so that
 * nothing of them stays in memory.
 */
export class Texts {
  #seen = new Hashes()
  /** By text, where it ends in its block, with its zero. */
  #ends = new Uint32Array(1 << 10)
  #blocks: Block[] = []
  #block = new Uint8Array(BLOCK)
  #used = 0
  #first = 1
  #packing = Promise.resolve()

  /** With text 0, the empty one. */
  get count() {
    return this.#seen.count
  }
  /** Adds the texts that are not here yet. Returns the ids of all. */
  add({ bytes, ends, a, b }: NewTexts): number[] {
    const ids = Array.from(ends, (end, k) => {
      const { count } = this
      const id = this.#seen.idOf(a[k], b[k])
      if (id < count) return id
      const start = k > 0 ? ends[k - 1] : 0
      const size = end - start
      if (this.#used + size > this.#block.length) {
        this.#close(id)
        this.#block = new Uint8Array(Math.max(BLOCK, size))
      }
      this.#block.set(bytes.subarray(start, end), this.#used)
      if (id === this.#ends.length) this.#ends = grow(this.#ends, id * 2)
      this.#ends[id] = this.#used += size
      return id
    })
    for (const list of [bytes, ends, a, b]) release(list)
    return ids
  }
  #close(next: number) {
    if (this.#used === 0) return
    const bytes = this.#block.subarray(0, this.#used)
    const first = this.#first
    this.#first = next
    this.#used = 0
    // One after another, as blocks are found by their order.
    this.#packing = this.#packing.then(async () => {
      this.#blocks.push({ packed: await pack(bytes), size: bytes.length, first, next })
      release(bytes)
    })
  }
  /** Waits until all full blocks are packed. */
  settle = () => this.#packing
  /** Packs the rest, and gives back what only adding needs. */
  async finish() {
    if (this.#used === 0) release(this.#block)
    this.#close(this.count)
    await this.settle()
    this.#seen.release()
    this.#ends = grow(this.#ends, this.count)
  }

  /** Bytes in a text. */
  sizeOf(id: number): number {
    return id === 0 ? 0 : this.#ends[id] - 1 - this.#startOf(id, this.#blockOf(id))
  }
  #startOf = (id: number, { first }: Block) => (id === first ? 0 : this.#ends[id - 1])
  #blockOf(id: number): Block {
    let [a, b] = [0, this.#blocks.length]
    while (b - a > 1) {
      const mid = (a + b) >> 1
      if (this.#blocks[mid].first <= id) a = mid
      else b = mid
    }
    return this.#blocks[a]
  }

  async get(id: number): Promise<string> {
    return (await this.read([id]))[0]
  }
  /** At most `limit` bytes of each of these texts. */
  async read(ids: ArrayLike<number>, limit = Infinity): Promise<string[]> {
    const decoder = new TextDecoder()
    const out = new Array<string>(ids.length).fill('')
    // By id, so that each block is unpacked once.
    const order = Uint32Array.from(ids, (_, i) => i).filter((i) => ids[i] !== 0).sort((x, y) => ids[x] - ids[y]) // prettier-ignore
    let block: Block | undefined
    let bytes = new Uint8Array(0)
    for (let k = 0; k < order.length; k++) {
      const id = ids[order[k]]
      if (k > 0 && ids[order[k - 1]] === id) {
        out[order[k]] = out[order[k - 1]]
        continue
      }
      if (!block || id >= block.next) {
        block = this.#blockOf(id)
        release(bytes)
        bytes = await unpack(block.packed, block.size)
      }
      const start = this.#startOf(id, block)
      out[order[k]] = decoder.decode(bytes.subarray(start, Math.min(this.#ends[id] - 1, start + limit)))
    }
    release(bytes)
    return out
  }

  /** Marks, by text id, those that contain `needle`, ignoring case. A block is searched as one, which is far faster than text by text. */
  find(needle: string): Promise<Uint8Array> {
    const q = needle.toLowerCase()
    return this.#mark((low, ends, mark) => {
      for (let k = 0, pos = low.indexOf(q); pos >= 0; pos = low.indexOf(q, ends[k])) {
        while (ends[k] <= pos) k++
        mark(k)
      }
    })
  }
  /** Marks the texts that match a pattern. It runs on lowered text, so it has to ignore case. */
  test(pattern: RegExp): Promise<Uint8Array> {
    return this.#mark((low, ends, mark) => {
      for (let k = 0; k < ends.length; k++) if (pattern.test(low.slice(k > 0 ? ends[k - 1] : 0, ends[k] - 1))) mark(k)
    })
  }
  async #mark(search: (low: string, ends: Uint32Array, mark: (k: number) => void) => void): Promise<Uint8Array> {
    const marks = new Uint8Array(this.count)
    const decoder = new TextDecoder()
    for (const { packed, size, first, next } of this.#blocks) {
      const bytes = await unpack(packed, size)
      const low = decoder.decode(bytes).toLowerCase()
      release(bytes)
      let ends = this.#ends.subarray(first, next)
      // Lowering and decoding may change lengths, so look for the zeros.
      if (low.length !== size) {
        let at = 0
        ends = ends.map(() => (at = low.indexOf('\0', at) + 1))
      }
      search(low, ends, (k) => (marks[first + k] = 1))
    }
    return marks
  }
}
