/**
 * Reads JSON as strictly as a parser, and says where it is wrong and why. It
 * also counts what laying it out takes. A parser of the browser can't be used
 * for that: it does not always say where, and it rounds long numbers and drops
 * repeated names.
 */
import { FileError } from '#shared/core/zip.ts'

export type Bytes = Uint8Array<ArrayBuffer>

/** What `lay` needs to know of JSON that is right. */
export interface Counts {
  /** Bytes once it is laid out, without indentation. */
  size: number
  lines: number
  /** How many names there are, each followed by a space once it is laid out. */
  names: number
}
/** The first thing that is wrong. */
export interface Wrong {
  /** The byte where it is. */
  at: number
  why: string
}

/** Depths are kept in two bytes. */
const DEEPEST = 65_535
const TOLD = 4 << 20
const OPEN = { 123: '{', 91: '[' } as Record<number, string>
const CLOSE = { 123: 125, 91: 93 } as Record<number, number>

export const isSpace = (c: number) => c === 32 || c === 10 || c === 13 || c === 9
const isDigit = (c: number) => c >= 48 && c <= 57
const isHex = (c: number) => isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102)
const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const WORDS = ['true', 'false', 'null'].map(ascii)
const ESCAPES = new Set(ascii('"\\/bfnrt'))

class Stop {
  wrong: Wrong
  constructor(wrong: Wrong) {
    this.wrong = wrong
  }
}
function fail(at: number, why: string): never {
  throw new Stop({ at, why })
}

/** The line of a byte, from 1. Lines end as in a text field: with \n, \r\n or \r. */
export function lineAt(b: Bytes, at: number): number {
  let line = 1
  for (let i = 0; i < at; i++) if (b[i] === 10 || (b[i] === 13 && b[i + 1] !== 10)) line++
  return line
}

/** The text from here on, or a part of it. The bytes are UTF-8, so only the last character can be cut, and is left out. */
const textAt = (b: Bytes, at: number, most: number) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(b.subarray(at, at + most), { stream: true })

/** A character, as it can be told apart. Many spaces and marks look like others, or like nothing. */
function named(char: string): string {
  const code = `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`
  if (char === '\u00a0') return `a no-break space (${code}), which JSON does not take for a space`
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(char) ? char : `the character ${code}`
}

/** Why what is here can't be a name or a value. */
function unexpected(b: Bytes, at: number, expected: string): string {
  const [char] = textAt(b, at, 4)
  if (char === "'") return "JSON needs double quotes, not single ones."
  if (/[“”„‟]/.test(char)) return `This is a curly quote (${char}). JSON needs straight ones (").`
  if (char === '/') return "JSON can't have comments."
  const word = /^[\p{L}_$][\p{L}\p{N}_$-]*/u.exec(textAt(b, at, 40))?.[0]
  if (word && expected === 'value') {
    const small = word.toLowerCase()
    if (small !== word && ['true', 'false', 'null'].includes(small)) return `Write ${small} in small letters.`
    if (['NaN', 'Infinity', 'undefined', 'None', 'nil'].includes(word)) return `JSON has no ${word}. Use null.`
  }
  if (word) return `A ${expected === 'name' ? 'name' : 'text'} needs double quotes around it.`
  if (char === '+') return "A number can't start with +."
  if (char === '.') return 'A number needs a digit before the point.'
  return `A ${expected} is expected here, not ${named(char)}.`
}

/** Goes through JSON once. `onProgress` gets the bytes read and the lines so far. */
export function check(b: Bytes, onProgress?: (read: number, lines: number) => void): Counts | Wrong {
  let i = 0
  let [size, lines, names] = [0, 1, 0]
  /** Where what is still open was opened. */
  const open: number[] = []
  const opened = () => `the ${OPEN[b[open.at(-1)!]]} on line ${lineAt(b, open.at(-1)!).toLocaleString('en')}`

  function text() {
    const from = i++
    for (;;) {
      const c = b[i]
      if (i >= b.length) fail(from, 'This text has no closing quote.')
      if (c === 34) break
      if (c === 92) {
        const next = b[i + 1]
        if (next === 117) {
          for (let k = 2; k < 6; k++) if (i + k >= b.length || !isHex(b[i + k])) fail(i, '\\u needs four digits from 0 to 9 and A to F after it.')
          i += 6
        } else if (ESCAPES.has(next)) i += 2
        else if (i + 1 >= b.length) fail(from, 'This text has no closing quote.')
        else fail(i, 'A backslash has a meaning of its own in JSON, but not before this character. For a plain backslash, write two.')
      } else if (c === 10 || c === 13) fail(i, 'This text goes over the end of the line. Close it with a quote, or write the line break as \\n.')
      else if (c === 9) fail(i, 'A tab inside a text has to be written as \\t.')
      else if (c < 32) fail(i, `The character U+${c.toString(16).toUpperCase().padStart(4, '0')} can't be in a text. Write it as \\u${c.toString(16).padStart(4, '0')}.`)
      else i++
    }
    i++
    size += i - from
  }
  function number() {
    const from = i
    const digits = () => {
      if (!isDigit(b[i])) fail(Math.min(i, b.length), 'This number is not complete: a digit is missing.')
      while (isDigit(b[i])) i++
    }
    if (b[i] === 45) i++
    if (b[i] === 48) {
      i++
      if (isDigit(b[i])) fail(from, "A number can't start with 0.")
    } else digits()
    if (b[i] === 46) {
      i++
      digits()
    }
    if (b[i] === 101 || b[i] === 69) {
      i++
      if (b[i] === 43 || b[i] === 45) i++
      digits()
    }
    size += i - from
  }
  function word() {
    const found = WORDS.find((w) => w.every((c, k) => b[i + k] === c))
    if (!found) fail(i, unexpected(b, i, 'value'))
    i += found!.length
    size += found!.length
  }
  function close() {
    open.pop()
    size++
    i++
  }

  function read(): Counts {
    /** What comes next, and what was just before it. */
    let want: 'name' | 'value' | 'next' = 'value'
    let after: '' | 'open' | 'comma' | 'colon' = ''
    let tell = TOLD
    for (;;) {
      while (isSpace(b[i])) i++
      if (i >= tell) {
        onProgress?.(i, lines)
        tell = i + TOLD
      }
      const c = b[i]
      const parent = open.length ? b[open[open.length - 1]] : 0
      if (i >= b.length) {
        if (want === 'next' && !parent) break
        fail(b.length, parent ? `The JSON ends too soon: ${opened()} is not closed.` : 'There is no JSON here, only space.')
      }
      if (want === 'next') {
        if (!parent) fail(i, 'The JSON is complete before this. Only one value can be formatted at a time.')
        if (c === 44) {
          size++
          i++
          lines++
          after = 'comma'
          want = parent === 123 ? 'name' : 'value'
        } else if (c === CLOSE[parent]) close()
        else if (c === 125 || c === 93) fail(i, `This ${String.fromCharCode(c)} does not fit: ${opened()} is still open.`)
        else if (c === 47) fail(i, unexpected(b, i, 'comma'))
        else if (c === 34 || OPEN[c]) fail(i, 'A comma is missing before this.')
        else fail(i, `A comma or ${String.fromCharCode(CLOSE[parent])} is expected here, not ${named([...textAt(b, i, 4)][0])}.`)
      } else if (c === CLOSE[parent] && after === 'open') {
        lines -= 2
        close()
        want = 'next'
      } else if (c === CLOSE[parent] && after === 'comma') fail(i, `There is a comma before this ${String.fromCharCode(c)}, but nothing between them.`)
      else if (want === 'name') {
        if (c !== 34) fail(i, unexpected(b, i, 'name'))
        text()
        while (isSpace(b[i])) i++
        if (b[i] !== 58) fail(Math.min(i, b.length), 'A name needs a colon and a value after it.')
        i++
        size += 2
        names++
        after = 'colon'
        want = 'value'
      } else if (OPEN[c]) {
        if (open.length === DEEPEST) throw new FileError(`This JSON is nested more than ${DEEPEST.toLocaleString('en')} levels deep, which can't be shown.`)
        open.push(i)
        size++
        i++
        lines += 2
        after = 'open'
        want = c === 123 ? 'name' : 'value'
      } else {
        if (c === 34) text()
        else if (c === 45 || isDigit(c)) number()
        else word()
        want = 'next'
      }
    }
    return { size: size + lines - 1, lines, names }
  }

  try {
    return read()
  } catch (e) {
    if (e instanceof Stop) return e.wrong
    throw e
  }
}

/** Where something is wrong, to show it. */
export interface Problem {
  why: string
  /** From 1. A column is a character, as editors count them. */
  line: number
  column: number
  /** The line around it, with the character itself apart. */
  before: string
  here: string
  after: string
  /** Whether the line goes on at either side. */
  cut: [before: boolean, after: boolean]
}

const AROUND = 160

export function locate(b: Bytes, { at, why }: Wrong): Problem {
  const ends = (c: number) => c === 10 || c === 13
  let start = at
  while (start > 0 && !ends(b[start - 1])) start--
  // A line break that is wrong belongs to the line that it ends.
  let end = at
  while (end < b.length && !ends(b[end]) && end < at + AROUND) end++
  let from = Math.max(start, at - AROUND)
  while (from > start && (b[from] & 0xc0) === 0x80) from++ // not inside a character
  const [here = '', ...rest] = textAt(b, at, end - at)
  let column = 1
  // In parts, as a file can be a single line.
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
  for (let i = start; i < at; i += TOLD) column += decoder.decode(b.subarray(i, Math.min(at, i + TOLD)), { stream: true }).length
  return { why, line: lineAt(b, at), column, before: textAt(b, from, at - from), here, after: rest.join(''), cut: [from > start, end < b.length && !ends(b[end])] }
}
