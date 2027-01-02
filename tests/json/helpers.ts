import { readText } from '#tools/json/core/open.ts'
import { type Indent, type Laid, write } from '#tools/json/core/lay.ts'

export function laid(text: string): Laid {
  const result = readText(text)
  if (result.is === 'wrong') throw new Error(`${result.problem.why} (${result.problem.line}:${result.problem.column})`)
  return result.laid
}
export const written = (text: string, indent: Indent = '  ') => new TextDecoder().decode(write(laid(text), indent))

/** Random numbers that are the same each run. */
export function random(seed: number) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const below = (n: number) => Math.floor(next() * n)
  const pick = <T>(from: readonly T[]) => from[below(from.length)]
  const text = () => Array.from({ length: below(6) }, () => pick(['a', 'B', ' ', '"', '\\', '{', '}', '[', ']', ':', ',', '\n', '\u0001', 'é', '\u2028', '😀', 'pyID'])).join('')
  const value = (depth = 0): unknown => {
    const kind = depth > 4 ? 'text' : pick(['text', 'number', 'word', 'list', 'object', 'object'])
    if (kind === 'number') return pick([0, -1.5, 1e30, 42, 2.5e-9])
    if (kind === 'word') return pick([true, false, null])
    if (kind === 'list') return Array.from({ length: below(4) }, () => value(depth + 1))
    if (kind === 'object') return Object.fromEntries(Array.from({ length: below(4) }, () => [text(), value(depth + 1)]))
    return text()
  }
  return { below, pick, text, value }
}
