/** Bytes to Base64, in parts, so that a file is never held as a whole. The browser can do it too, but only for all bytes at once. */
export type Bytes = Uint8Array<ArrayBuffer>

/** How the Base64 is written. One choice, as these do not go together: a data URL has no line breaks, and Base64url is for where a URL is. */
export type Form = 'standard' | 'url' | 'data' | 'mime' | 'pem'

const STANDARD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const ascii = (text: string): Bytes => new TextEncoder().encode(text)
const PLAIN = ascii(STANDARD)
const URL_SAFE = ascii(STANDARD.replace('+/', '-_'))
const EQUALS = 61

/** Characters on a line, and what ends one. */
const LINES: Partial<Record<Form, [length: number, end: Bytes]>> = {
  mime: [76, ascii('\r\n')],
  pem: [64, ascii('\n')],
}

export class Encoder {
  #emit: (bytes: Bytes) => void
  #signs: Bytes
  #padded: boolean
  #end: Bytes
  /** Bytes that are written together: a line, or three. */
  #group: number
  /** Those of the last part that did not fill a group. */
  #rest: Bytes = new Uint8Array()
  #first = true

  /** `type` is the kind of file, for a data URL. */
  constructor(form: Form, type: string, emit: (bytes: Bytes) => void) {
    this.#emit = emit
    this.#signs = form === 'url' ? URL_SAFE : PLAIN
    this.#padded = form !== 'url'
    const [length, end] = LINES[form] ?? [4, new Uint8Array()]
    this.#group = (length / 4) * 3
    this.#end = end
    if (form === 'data') emit(ascii(`data:${type || 'application/octet-stream'};base64,`))
  }

  push(bytes: Uint8Array) {
    let from = bytes
    if (this.#rest.length) {
      from = new Uint8Array(this.#rest.length + bytes.length)
      from.set(this.#rest)
      from.set(bytes, this.#rest.length)
    }
    const whole = from.length - (from.length % this.#group)
    this.#rest = from.slice(whole)
    if (whole) this.#write(from.subarray(0, whole))
  }
  end() {
    if (this.#rest.length) this.#write(this.#rest)
  }

  /** Whole groups, or the last one, which may be shorter. */
  #write(from: Uint8Array) {
    const signs = this.#signs
    const end = this.#end
    const group = this.#group
    const groups = Math.ceil(from.length / group)
    const over = from.length % 3
    const size = this.#padded || !over ? Math.ceil(from.length / 3) * 4 : Math.floor(from.length / 3) * 4 + over + 1
    const out = new Uint8Array(size + (groups - (this.#first ? 1 : 0)) * end.length)
    let o = 0
    for (let at = 0; at < from.length; at += group) {
      if (!this.#first && end.length) {
        out.set(end, o)
        o += end.length
      }
      this.#first = false
      const stop = Math.min(at + group, from.length)
      const full = stop - ((stop - at) % 3)
      for (let i = at; i < full; i += 3) {
        const three = (from[i] << 16) | (from[i + 1] << 8) | from[i + 2]
        out[o++] = signs[three >> 18]
        out[o++] = signs[(three >> 12) & 63]
        out[o++] = signs[(three >> 6) & 63]
        out[o++] = signs[three & 63]
      }
      if (full === stop) continue
      const [a, b] = [from[full], stop - full === 2 ? from[full + 1] : 0]
      out[o++] = signs[a >> 2]
      out[o++] = signs[((a & 3) << 4) | (b >> 4)]
      if (stop - full === 2) out[o++] = signs[(b & 15) << 2]
      if (this.#padded) while (o < out.length) out[o++] = EQUALS
    }
    this.#emit(out)
  }
}
