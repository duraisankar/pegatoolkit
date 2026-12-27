import { release } from './release.ts'

export const NULL_ID = 0
export const EMPTY_ID = 1

/**
 * String dictionary keyed by raw bytes. Repeated values (nearly all of them in
 * a trace or log) cost a hash and a byte compare, with no string allocation.
 */
export class Interner {
  readonly strings: string[] = ['', '']
  #byString = new Map<string, number>([['', EMPTY_ID]])
  #decoder: TextDecoder
  #unescape: (s: string) => string
  /** Whether bytes below 128 are ASCII. */
  #plain: boolean
  // Open-addressed table of entry numbers; entries map bytes -> string id.
  #table = new Int32Array(1 << 12)
  #hash = new Int32Array(1 << 11)
  #at = new Uint32Array((1 << 11) + 1)
  #id = new Uint32Array(1 << 11)
  #entries = 0
  #arena = new Uint8Array(1 << 16)

  /** `unescape` turns the stored spelling into the text, for formats such as XML that have one. */
  constructor(encoding = 'utf-8', unescape = (s: string) => s) {
    this.#decoder = new TextDecoder(encoding)
    this.#unescape = unescape
    this.#plain = /^(utf-8|iso-8859|windows)/.test(this.#decoder.encoding)
  }

  string(s: string): number {
    let id = this.#byString.get(s)
    if (id === undefined) {
      id = this.strings.length
      this.strings.push(s)
      this.#byString.set(s, id)
    }
    return id
  }

  bytes(buf: Uint8Array, start: number, end: number): number {
    if (end <= start) return EMPTY_ID
    let h = 0x811c9dc5 | 0
    let seen = 0
    for (let i = start; i < end; i++) {
      h = Math.imul(h ^ buf[i], 0x01000193)
      seen |= buf[i]
    }
    h ^= h >>> 15

    const len = end - start
    const mask = this.#table.length - 1
    let slot = h & mask
    for (let e; (e = this.#table[slot]) !== 0; slot = (slot + 1) & mask) {
      e--
      if (this.#hash[e] === h && this.#at[e + 1] - this.#at[e] === len && this.#same(e, buf, start, len)) {
        return this.#id[e]
      }
    }

    const id = this.string(this.#unescape(this.#decode(buf.subarray(start, end), seen < 128)))
    this.#insert(slot, h, buf, start, end, id)
    return id
  }

  // Chrome keeps some 200 bytes with each text from a decoder, so short ones are made without it.
  #decode = (bytes: Uint8Array, ascii: boolean) => (ascii && this.#plain && bytes.length < 200 ? String.fromCharCode.apply(null, bytes as never) : this.#decoder.decode(bytes))

  /** The strings. Nothing can be added after, as what that needs is given back. */
  finish(): string[] {
    for (const a of [this.#table, this.#hash, this.#at, this.#id, this.#arena]) release(a)
    this.#byString.clear()
    return this.strings
  }

  #same(e: number, buf: Uint8Array, start: number, len: number): boolean {
    const arena = this.#arena
    const at = this.#at[e]
    for (let i = 0; i < len; i++) if (arena[at + i] !== buf[start + i]) return false
    return true
  }

  #insert(slot: number, h: number, buf: Uint8Array, start: number, end: number, id: number) {
    const e = this.#entries++
    if (e === this.#hash.length) {
      this.#hash = grow(this.#hash, e * 2)
      this.#id = grow(this.#id, e * 2)
      this.#at = grow(this.#at, e * 2 + 1)
    }
    const at = this.#at[e]
    const next = at + end - start
    if (next > this.#arena.length) this.#arena = grow(this.#arena, next * 2)
    this.#arena.set(buf.subarray(start, end), at)
    this.#at[e + 1] = next
    this.#hash[e] = h
    this.#id[e] = id
    this.#table[slot] = e + 1

    if (this.#entries * 2 > this.#table.length) {
      const table = new Int32Array(this.#table.length * 2)
      const mask = table.length - 1
      for (let i = 0; i < this.#entries; i++) {
        let s = this.#hash[i] & mask
        while (table[s] !== 0) s = (s + 1) & mask
        table[s] = i + 1
      }
      this.#table = table
    }
  }
}

/** Numbers for many things, such as the value each entry has. In the smallest type that fits, as there can be millions. */
export type Ids = Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>
/** Room for numbers below `limit`. */
export const idsFor = (length: number, limit: number): Ids => new (limit <= 1 << 8 ? Uint8Array : limit <= 1 << 16 ? Uint16Array : Uint32Array)(length)
/** Numbers that are added one by one. They take more room only once there are more, or larger ones. */
export class IdList {
  #ids: Ids = new Uint8Array(1 << 12)
  #limit = 1 << 8
  /** How many were added by `push` and `append`. */
  count = 0

  set(at: number, id: number) {
    if (at >= this.#ids.length || id >= this.#limit) this.#fit(at + 1, id + 1)
    this.#ids[at] = id
  }
  push(id: number) {
    this.set(this.count++, id)
  }
  /** Adds many, or what `to` has for each of them, all below `limit`. */
  append(ids: Ids, limit = 2 ** (8 * ids.BYTES_PER_ELEMENT), to?: IdList) {
    const at = this.count
    this.#fit((this.count += ids.length), limit)
    if (!to) return this.#ids.set(ids, at)
    const [out, of] = [this.#ids, to.#ids]
    for (let i = 0; i < ids.length; i++) out[at + i] = of[ids[i]]
  }
  /** Makes room for this many, all below `limit`. */
  #fit(length: number, limit: number) {
    if (length > this.#ids.length) this.#ids = grow(this.#ids, Math.max(length, this.#ids.length * 2))
    if (limit <= this.#limit) return
    this.#limit = limit <= 1 << 16 ? 1 << 16 : 2 ** 32
    const old = this.#ids
    this.#ids = idsFor(old.length, this.#limit)
    this.#ids.set(old)
    release(old)
  }
  get(at: number): number {
    return this.#ids[at]
  }
  /** Leaves out the numbers whose place does not pass. */
  keep(passes: (at: number) => boolean) {
    let to = 0
    for (let i = 0; i < this.count; i++) if (passes(i)) this.#ids[to++] = this.#ids[i]
    this.count = to
  }
  /** Whether another list has the same numbers. */
  isSame(other: IdList): boolean {
    if (other.count !== this.count) return false
    for (let i = 0; i < this.count; i++) if (this.#ids[i] !== other.#ids[i]) return false
    return true
  }
  /** The first `count`. The one after them becomes the first of the list. */
  take(count: number): Ids {
    const out = this.#ids.slice(0, count)
    this.#ids[0] = this.#ids[count]
    return out
  }
  /** Copies those that were added to a place in `out`, and gives back their memory. */
  moveTo(out: Ids, at: number) {
    out.set(this.#ids.subarray(0, this.count), at)
    this.release()
  }
  release() {
    release(this.#ids)
  }
}

type Growable = Uint8Array | Uint16Array | Int32Array | Uint32Array | Float64Array

/** Moves numbers to a larger array. The one they were in becomes empty, so its memory is free at once. */
export function grow<T extends Growable>(a: T, length: number): T {
  const { constructor, buffer, BYTES_PER_ELEMENT } = a
  return new (constructor as new (b: ArrayBuffer) => T)((buffer as ArrayBuffer).transfer(length * BYTES_PER_ELEMENT))
}
