/** The text in the editor, which may be no valid JSON, or not laid out. */
import type { Lined } from './lay.ts'

/** The lines of any text, to find something in them. */
export function linesOf(text: string): Lined {
  const bytes = new TextEncoder().encode(text)
  const starts = [0]
  for (let at = bytes.indexOf(10); at >= 0; at = bytes.indexOf(10, at + 1)) starts.push(at + 1)
  starts.push(bytes.length + 1)
  return { bytes, starts: Uint32Array.from(starts) }
}

const isSpace = (text: string, at: number) => /\s/.test(text[at])

/** Where a place in a text is once the space in it has changed: after the same character. */
export function sameSpot(before: string, at: number, after: string): number {
  let count = 0
  for (let i = 0; i < at; i++) if (!isSpace(before, i)) count++
  let i = 0
  for (; count > 0 && i < after.length; i++) if (!isSpace(after, i)) count--
  return i
}

/** The place of a line and column, both from 1. */
export function placeOf(text: string, line: number, column: number): number {
  let at = 0
  for (let n = 1; n < line; n++) at = text.indexOf('\n', at) + 1
  return at + column - 1
}
