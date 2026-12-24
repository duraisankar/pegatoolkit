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
    for (let i = start; i < end; i++) h = Math.imul(h ^ buf[i], 0x01000193)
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

    const id = this.string(this.#unescape(this.#decoder.decode(buf.subarray(start, end))))
    this.#insert(slot, h, buf, start, end, id)
    return id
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

type Growable = Uint8Array | Uint16Array | Int32Array | Uint32Array | Float64Array

export function grow<T extends Growable>(a: T, length: number): T {
  const b = new (a.constructor as new (n: number) => T)(length)
  b.set(a)
  return b
}
