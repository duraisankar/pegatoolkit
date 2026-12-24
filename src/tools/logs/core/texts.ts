import { grow } from '#shared/core/interner.ts'

/** The different texts of one file, by id. */
export interface TextPart {
  start: Uint32Array
  end: Uint32Array
  hash: Int32Array
}

/**
 * Stores each different text once, as a place in the files' bytes. Most of a
 * log is the same stack traces again, so searching these is far less work than
 * searching the files.
 */
export class Texts {
  /** Text 0 is the empty one. */
  count = 1
  file = new Uint16Array(1 << 10)
  start = new Uint32Array(1 << 10)
  end = new Uint32Array(1 << 10)
  #hash = new Int32Array(1 << 10)
  #table = new Int32Array(1 << 11)
  #files: Uint8Array[]
  #decoder = new TextDecoder()

  constructor(files: Uint8Array[]) {
    this.#files = files
  }

  add(file: number, start: number, end: number): number {
    if (end <= start) return 0
    const buf = this.#files[file]
    let h = 0x811c9dc5 | 0
    for (let i = start; i < end; i++) h = Math.imul(h ^ buf[i], 0x01000193)
    return this.#put(file, start, end, h ^ (h >>> 15))
  }
  /** Adds the texts of one file. Returns their ids here. */
  addAll({ start, end, hash }: TextPart, file: number): Uint32Array {
    const ids = new Uint32Array(start.length)
    for (let id = 1; id < ids.length; id++) ids[id] = this.#put(file, start[id], end[id], hash[id])
    return ids
  }
  /** What `addAll` needs. */
  part(): TextPart {
    return { start: this.start.slice(0, this.count), end: this.end.slice(0, this.count), hash: this.#hash.slice(0, this.count) }
  }

  #put(file: number, start: number, end: number, h: number): number {
    const buf = this.#files[file]
    const mask = this.#table.length - 1
    let slot = h & mask
    for (let id; (id = this.#table[slot]) !== 0; slot = (slot + 1) & mask) {
      if (this.#hash[id] === h && this.#same(id, buf, start, end)) return id
    }

    const id = this.count++
    if (id === this.file.length) {
      this.file = grow(this.file, id * 2)
      this.start = grow(this.start, id * 2)
      this.end = grow(this.end, id * 2)
      this.#hash = grow(this.#hash, id * 2)
    }
    this.file[id] = file
    this.start[id] = start
    this.end[id] = end
    this.#hash[id] = h
    this.#table[slot] = id
    if (this.count * 2 > this.#table.length) this.#rehash()
    return id
  }

  /** At most `limit` bytes of a text. */
  get(id: number, limit = Infinity): string {
    if (id === 0) return ''
    const start = this.start[id]
    return this.#decoder.decode(this.#files[this.file[id]].subarray(start, Math.min(this.end[id], start + limit)))
  }
  bytes(id: number): Uint8Array {
    return this.#files[this.file[id]].subarray(this.start[id], this.end[id])
  }

  #same(id: number, buf: Uint8Array, start: number, end: number): boolean {
    const at = this.start[id]
    if (this.end[id] - at !== end - start) return false
    const other = this.#files[this.file[id]]
    for (let i = start, k = at; i < end; i++, k++) if (buf[i] !== other[k]) return false
    return true
  }
  #rehash() {
    const table = new Int32Array(this.#table.length * 2)
    const mask = table.length - 1
    for (let id = 1; id < this.count; id++) {
      let slot = this.#hash[id] & mask
      while (table[slot] !== 0) slot = (slot + 1) & mask
      table[slot] = id
    }
    this.#table = table
  }
}

const CHUNK = 4 << 20
interface Chunk {
  low: string
  /** The first text in it, and where each one starts. */
  first: number
  at: Uint32Array
}

/** Finds which of many texts contain something, ignoring case. They are searched joined, which is far faster than one by one. */
class Haystack {
  protected chunks: Chunk[] = []
  protected count = 0
  /** Adds what is not added yet, a part at a time. False when all are in. */
  prepare(): boolean {
    return false
  }

  /** Marks, by text id, those that contain `needle`. */
  find(needle: string): Uint8Array {
    while (this.prepare());
    const marks = new Uint8Array(this.count)
    const q = needle.toLowerCase()
    for (const { low, first, at } of this.chunks) {
      for (let pos = low.indexOf(q); pos >= 0; ) {
        let a = 0
        let b = at.length - 1 // the last one that starts at or before pos
        while (b - a > 1) {
          const mid = (a + b) >> 1
          if (at[mid] <= pos) a = mid
          else b = mid
        }
        marks[first + a] = 1
        pos = low.indexOf(q, at[a + 1])
      }
    }
    return marks
  }

  /** Marks the texts that match a pattern. It runs on lowered text, so it has to ignore case. */
  test(pattern: RegExp): Uint8Array {
    while (this.prepare());
    const marks = new Uint8Array(this.count)
    for (const { low, first, at } of this.chunks) {
      for (let k = 0; k < at.length - 1; k++) if (pattern.test(low.slice(at[k], at[k + 1] - 1))) marks[first + k] = 1
    }
    return marks
  }
}

/** Searches the values of a field. Value 0 is the empty one, and is never found. */
export class ValueSearch extends Haystack {
  constructor(values: string[]) {
    super()
    this.count = values.length
    const lows = values.slice(1).map((v) => v.toLowerCase())
    const at = new Uint32Array(lows.length + 1)
    for (let k = 0; k < lows.length; k++) at[k + 1] = at[k] + lows[k].length + 1
    if (lows.length) this.chunks.push({ low: lows.join('\0') + '\0', first: 1, at })
  }
}

/** Searches messages or stack traces. */
export class TextSearch extends Haystack {
  #texts: Texts
  #done = 1 // texts indexed so far

  constructor(texts: Texts) {
    super()
    this.#texts = texts
  }

  prepare(): boolean {
    const t = this.#texts
    this.count = t.count
    if (this.#done >= t.count) return false
    const first = this.#done
    let size = 0
    let to = first
    do size += t.end[to] - t.start[to++] + 1
    while (to < t.count && size + t.end[to] - t.start[to] < CHUNK)
    const joined = new Uint8Array(size)
    let p = 0
    for (let id = first; id < to; id++) {
      const bytes = t.bytes(id)
      joined.set(bytes, p)
      // Zero separates texts, so it can't be inside one.
      if (bytes.includes(0)) for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0) joined[p + i] = 32
      p += bytes.length + 1
    }
    const low = new TextDecoder().decode(joined).toLowerCase()
    const at = new Uint32Array(to - first + 1)
    // Lowering and decoding may change lengths, so look for the separators.
    for (let k = 1; k < at.length; k++) at[k] = low.indexOf('\0', at[k - 1]) + 1
    this.chunks.push({ low, first, at })
    this.#done = to
    return true
  }
}
