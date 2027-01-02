/**
 * JSON laid out to read, one value to a line. Only the space between values
 * changes, so they stay as they are written. It is kept as bytes without
 * indentation: that takes a fraction of the memory of a text, and another
 * indentation needs no new layout.
 */
import { FileError } from '#shared/core/zip.ts'
import { type Bytes, type Counts, isSpace } from './check.ts'

/** Lines of text. */
export interface Lined {
  /** UTF-8, with a line break between lines. */
  bytes: Bytes
  /** Where each line starts, and one more, as if another followed. */
  starts: Uint32Array<ArrayBuffer>
}
export interface Laid extends Lined {
  /** How deep each line is. */
  depths: Uint16Array<ArrayBuffer>
  /** For a line that opens something, the line that closes it. 0 for others. */
  ends: Uint32Array<ArrayBuffer>
  names: number
}
/** Spaces or a tab for each level. Null is for no space at all, all on one line. */
export type Indent = '  ' | '    ' | '\t' | null

/** More than this can't be handled as one text or file. */
const MOST = 1e9

/** Lays out JSON that `check` found right. */
export function lay(from: Bytes, { size, lines, names }: Counts): Laid {
  const bytes = new Uint8Array(size)
  const starts = new Uint32Array(lines + 1)
  const depths = new Uint16Array(lines)
  const ends = new Uint32Array(lines)
  const open: number[] = []
  let [to, line] = [0, 0]
  const next = () => {
    bytes[to++] = 10
    starts[++line] = to
    depths[line] = open.length
  }
  for (let i = 0; i < from.length; ) {
    const c = from[i++]
    if (isSpace(c)) continue
    if (c === 125 || c === 93) {
      const opener = open.pop()!
      next()
      ends[opener] = line
    }
    bytes[to++] = c
    if (c === 34) {
      for (let in_ = true; in_; ) {
        const t = (bytes[to++] = from[i++])
        if (t === 92) bytes[to++] = from[i++]
        else in_ = t !== 34
      }
    } else if (c === 123 || c === 91) {
      while (isSpace(from[i])) i++
      if (from[i] === c + 2) bytes[to++] = from[i++]
      else {
        open.push(line)
        next()
      }
    } else if (c === 44) next()
    else if (c === 58) bytes[to++] = 32
  }
  starts[lines] = size + 1
  return { bytes, starts, depths, ends, names }
}

export const countLines = ({ starts }: Lined) => starts.length - 1
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
/** A line, without its indentation. */
export const lineOf = ({ bytes, starts }: Lined, line: number) => decoder.decode(bytes.subarray(starts[line], starts[line + 1] - 1))

/** Where the name that a line starts with ends, or 0 when it has none. */
export function nameIn(line: string): number {
  const name = /^"[^"\\]*(?:\\.[^"\\]*)*"(?=:)/.exec(line)
  return name ? name[0].length : 0
}
/** The same in bytes, from and to a place in them. */
function nameEnd(bytes: Bytes, from: number): number {
  if (bytes[from] !== 34) return 0
  let i = from + 1
  while (bytes[i] !== 34) i += bytes[i] === 92 ? 2 : 1
  return bytes[i + 1] === 58 ? i + 1 : 0
}

/** How many bytes `write` gives. */
export function sizeOf({ bytes, depths, names }: Laid, indent: Indent): number {
  if (indent === null) return bytes.length - (depths.length - 1) - names
  let levels = 0
  for (const d of depths) levels += d
  return bytes.length + levels * indent.length
}

/** All of it as it is copied or saved. */
export function write(laid: Laid, indent: Indent): Bytes {
  const { bytes, starts, depths } = laid
  const size = sizeOf(laid, indent)
  if (size > MOST) throw new FileError('With its indentation this is more than 1 GB, as it is nested very deep. Save it minified instead.')
  const out = new Uint8Array(size)
  const space = indent === '\t' ? 9 : 32
  let to = 0
  for (let line = 0; line < depths.length; line++) {
    const [from, end] = [starts[line], starts[line + 1] - 1]
    if (indent === null) {
      const colon = nameEnd(bytes, from)
      if (colon) {
        out.set(bytes.subarray(from, colon + 1), to)
        to += colon + 1 - from
      }
      const rest = colon ? colon + 2 : from
      out.set(bytes.subarray(rest, end), to)
      to += end - rest
    } else {
      const wide = depths[line] * indent.length
      out.fill(space, to, to + wide)
      to += wide
      const last = line === depths.length - 1
      out.set(bytes.subarray(from, last ? end : end + 1), to) // with its line break
      to += end - from + (last ? 0 : 1)
    }
  }
  return out
}

/** A place in the text: a line, and a character of it with its indentation. */
export interface Place {
  line: number
  at: number
}
/** The text between two places, as it is written with this indentation. Null when it is longer than `most`. */
export function textBetween(laid: Laid, indent: string, from: Place, to: Place, most: number): string | null {
  const { starts, depths } = laid
  const out: string[] = []
  let size = starts[to.line] - starts[from.line]
  for (let line = from.line; line <= to.line && size <= most; line++) {
    const text = indent.repeat(depths[line]) + lineOf(laid, line)
    out.push(text.slice(line === from.line ? from.at : 0, line === to.line ? to.at : undefined))
    size += depths[line] * indent.length
  }
  return size > most ? null : out.join('\n')
}
