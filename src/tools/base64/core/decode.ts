/**
 * Base64 to bytes, in parts. Takes both alphabets, line breaks, data URLs and
 * PEM blocks. Programs differ in what else they take, so whatever a strict one
 * would refuse is said, and a character that does not belong there ends it
 * instead of being skipped.
 */
import type { Bytes } from './encode.ts'

export interface Problem {
  /** From 1. */
  line: number
  column: number
  why: string
}
export interface Ended {
  /** Why nothing is shown, or null. */
  problem: Problem | null
  /** What was assumed, left out or is unusual about what was read. */
  notes: string[]
  /** What a data URL says that it holds. */
  type: string | null
  /** The name of a PEM block, such as CERTIFICATE. */
  block: string | null
}

const [SPACE, BREAK, EQUALS, OTHER] = [64, 65, 66, 67]
const DASH = 45
const MEANS = new Uint8Array(256).fill(OTHER)
for (const [i, c] of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].entries()) MEANS[c.charCodeAt(0)] = i
for (const [c, means] of [['-', 62], ['_', 63], ['=', EQUALS], [' ', SPACE], ['\t', SPACE], ['\r', SPACE], ['\n', BREAK]] as const) MEANS[c.charCodeAt(0)] = means // prettier-ignore

/** What can stand before the Base64. Only ASCII, so that a place in the bytes is a place in the text. */
const DATA = /^\s*data:([\x21-\x2b\x2d-\x7e]*);base64,/i
const PEM = /^\s*-----BEGIN ([\x20-\x2c\x2e-\x7e]+)-----/
/** More than that is no start of either. */
const HEAD = 4096

const named = (c: string) => (/[\p{L}\p{N}\p{P}\p{S}]/u.test(c) ? `"${c}"` : `An invisible character (U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')})`)
const HINTS: Record<string, string> = {
  '%': ' If this comes from a URL, decode its percent signs first: %2B is +, %2F is / and %3D is =.',
  '.': ' If this is a JWT, open it in the JWT decoder.',
}

export class Decoder {
  #emit: (bytes: Bytes) => void
  #started = false
  #type: string | null = null
  /** Whether it is a data URL of another kind. */
  #other = false
  #block: string | null = null
  /** The start of what follows a PEM block. */
  #after: string | null = null

  #line = 1
  /** Bytes before this part, and before this line. */
  #before = 0
  #lineAt = 0

  /** The bits of up to three characters that wait for a fourth. */
  #bits = 0
  #waiting = 0
  #any = false
  #equals = 0
  #plain = false
  #url = false
  /** Whether this line has a character, and then a space. */
  #inLine = false
  #gap = false
  /** Whether a space stood between two characters on a line, where a + may have been. */
  #gaps = false

  #wrong: { line: number; column: number; bytes: number[]; late: boolean } | null = null

  constructor(emit: (bytes: Bytes) => void) {
    this.#emit = emit
  }
  /** Whether something was found that ends it. */
  get wrong() {
    return this.#wrong !== null
  }

  push(bytes: Uint8Array) {
    let i = 0
    if (!this.#started) {
      this.#started = true
      const head = new TextDecoder('latin1').decode(bytes.subarray(0, HEAD))
      const [data, pem] = [DATA.exec(head), PEM.exec(head)]
      if (data) this.#type = data[1].split(';')[0].toLowerCase() || 'text/plain' // what it means without one
      else this.#other = /^\s*data:/i.test(head)
      if (pem) this.#block = pem[1]
      for (const end = (data ?? pem)?.[0].length ?? 0; i < end; i++) if (bytes[i] === 10) this.#newLine(i)
    }
    // A character may be cut by the end of a part.
    if (this.#wrong) {
      while (i < bytes.length && this.#wrong.bytes.length < 4) this.#wrong.bytes.push(bytes[i++])
      return
    }
    if (this.#after !== null) return this.#rest(bytes)

    const out = new Uint8Array(Math.ceil((bytes.length * 3) / 4) + 3)
    let o = 0
    let bits = this.#bits
    let waiting = this.#waiting
    let inLine = this.#inLine
    let gap = this.#gap
    for (; i < bytes.length; i++) {
      const c = bytes[i]
      const means = MEANS[c]
      if (means < 64) {
        if (c === DASH && this.#block !== null && !inLine) {
          this.#after = ''
          this.#rest(bytes.subarray(i))
          break
        }
        if (this.#equals) {
          this.#stop(bytes, i, true)
          break
        }
        if (means > 61) {
          if (c === 43 || c === 47) this.#plain = true
          else this.#url = true
        }
        if (gap) {
          this.#gaps = true
          gap = false
        }
        inLine = this.#any = true
        bits = (bits << 6) | means
        if (++waiting === 4) {
          out[o++] = bits >> 16
          out[o++] = bits >> 8
          out[o++] = bits
          bits = waiting = 0
        }
      } else if (means === SPACE) {
        if (c === 32 && inLine) gap = true
      } else if (means === BREAK) {
        this.#newLine(i)
        inLine = gap = false
      } else if (means === EQUALS) this.#equals++
      else {
        this.#stop(bytes, i, false)
        break
      }
    }
    this.#bits = bits
    this.#waiting = waiting
    this.#inLine = inLine
    this.#gap = gap
    this.#before += bytes.length
    if (o) this.#emit(out.subarray(0, o))
  }

  end(): Ended {
    const notes: string[] = []
    const done = (problem: Problem | null): Ended => ({ problem, notes, type: this.#type, block: this.#block })
    if (this.#wrong) {
      const { line, column, bytes, late } = this.#wrong
      const c = [...new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(bytes))][0]
      if (late) return done({ line, column, why: 'There is more after the = that ends the Base64. If these are several texts, decode them one by one.' })
      return done({ line, column, why: `${named(c)} is not a Base64 character.${this.#other ? ' Of data URLs, only those with ;base64 can be decoded.' : (HINTS[c] ?? '')}` })
    }
    if (!this.#any) return done({ line: 1, column: 1, why: 'There is no Base64 in this.' })

    const [waiting, bits, equals] = [this.#waiting, this.#bits, this.#equals]
    if (waiting === 2) this.#emit(Uint8Array.of(bits >> 4))
    if (waiting === 3) this.#emit(Uint8Array.of(bits >> 10, bits >> 2))
    if (waiting === 1) notes.push('It is not complete: one character is missing or too many, so it was probably cut off. The last character is left out.')
    else {
      const needs = waiting ? 4 - waiting : 0
      if (equals && equals !== needs) notes.push(`It ends with ${equals} =, where ${needs === 0 ? 'none belongs' : needs === 1 ? 'one belongs' : 'two belong'}. Some programs refuse it, and a part may be missing.`)
      // Base64url has none. Without - and _ it can't be told whether it is that.
      else if (!equals && needs && !this.#url) notes.push(`It has no ${'='.repeat(needs)} at the end. Base64url leaves it out, and programs that expect plain Base64 may refuse it.`)
      if (waiting && bits & (waiting === 2 ? 15 : 3)) notes.push('Its last character has bits that belong to no byte. They are left out, as most programs do. It may have been cut off or changed.')
    }
    if (this.#plain && this.#url) notes.push('It mixes + or / with - or _, which are of two kinds of Base64. Most programs refuse that.')
    if (this.#gaps) notes.push('It has spaces within a line, which are left out. If they were a + before, as happens with text from a URL, the result is wrong.')
    if (this.#block !== null) {
      if (this.#after === null) notes.push(`The line with END ${this.#block} is missing, so a part may be missing too.`)
      else if (this.#after.trimEnd() !== `-----END ${this.#block}-----`) notes.push(`There is more after the first ${this.#block}. Only the first is decoded.`)
    }
    return done(null)
  }

  #newLine(i: number) {
    this.#line++
    this.#lineAt = this.#before + i + 1
  }
  #stop(bytes: Uint8Array, i: number, late: boolean) {
    this.#wrong = { line: this.#line, column: this.#before + i - this.#lineAt + 1, bytes: [...bytes.subarray(i, i + 4)], late }
  }
  /** Keeps enough to tell whether only the end of the block is there. */
  #rest(bytes: Uint8Array) {
    if (this.#after!.trimEnd().length > HEAD) return
    this.#after += new TextDecoder('latin1').decode(bytes.subarray(0, HEAD))
    if (bytes.length > HEAD && bytes.subarray(HEAD).some((c) => c > 32)) this.#after += ' and more'
  }
}
