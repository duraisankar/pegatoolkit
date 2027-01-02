/** Finding text in what is shown, in capital or small letters. */
import { countLines, type Lined } from './lay.ts'

/** Finding goes on up to here. More can't be gone through one by one. */
export const MOST_FOUND = 1_000_000
const PART = 1 << 20

export const patternOf = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')

export interface Found {
  /** The line of each match. One with several is in it as often. */
  lines: number[]
  /** Whether there are more than `MOST_FOUND`. */
  more: boolean
}

/** Goes through the lines in parts, so the page can do other things between them. The answer comes last. */
export function* find(lined: Lined, text: string): Generator<undefined, Found> {
  const { bytes, starts } = lined
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
  const pattern = patternOf(text)
  const lines: number[] = []
  const count = countLines(lined)
  for (let from = 0; from < count; ) {
    let to = from + 1
    while (to < count && starts[to + 1] - starts[from] <= PART) to++
    const part = decoder.decode(bytes.subarray(starts[from], starts[to] - 1))
    let line = from
    let end = part.indexOf('\n')
    for (const m of part.matchAll(pattern)) {
      while (end >= 0 && end < m.index) {
        line++
        end = part.indexOf('\n', end + 1)
      }
      if (lines.length === MOST_FOUND) return { lines, more: true }
      lines.push(line)
    }
    from = to
    yield
  }
  return { lines, more: false }
}

export interface Piece {
  text: string
  name: boolean
  hit: boolean
  /** Whether it is the match that the user is at. */
  now: boolean
}
export interface Shown {
  pieces: Piece[]
  /** Characters left out at either side, as a very long line would stop the page. */
  before: number
  after: number
}

/** A line cut in pieces that look different. `now` is which of its matches the user is at, or -1. A long line is cut to `most` characters, around that match. */
export function show(line: string, name: number, pattern: RegExp | null, now: number, most: number): Shown {
  const hits = pattern ? [...line.matchAll(pattern)].map((m) => [m.index, m.index + m[0].length]) : []
  const wanted = hits[now]?.[0] ?? 0
  let from = wanted < most / 2 ? 0 : Math.max(0, Math.min(line.length - most, Math.floor(wanted - most / 4)))
  let to = Math.min(line.length, from + most)
  // Not in the middle of a character that takes two.
  const split = (at: number) => at > 0 && at < line.length && /[\ud800-\udbff]/.test(line[at - 1]) && /[\udc00-\udfff]/.test(line[at])
  if (split(from)) from++
  if (split(to)) to--

  const pieces: Piece[] = []
  const add = (start: number, end: number, hit: boolean, isNow: boolean) => {
    for (const [a, b, isName] of [[start, Math.min(end, name), true], [Math.max(start, name), end, false]] as const) {
      const [x, y] = [Math.max(a, from), Math.min(b, to)]
      if (x < y) pieces.push({ text: line.slice(x, y), name: isName, hit, now: isNow })
    }
  }
  let at = 0
  hits.forEach(([start, end], i) => {
    add(at, start, false, false)
    add(start, end, true, i === now)
    at = end
  })
  add(at, line.length, false, false)
  return { pieces, before: from, after: line.length - to }
}
