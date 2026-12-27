import { expect, it } from 'vitest'
import { layOut, type Part, withHits } from '#tools/logs/core/json.ts'

const textOf = (parts: Part[]) => parts.map((p) => p.text).join('')
const kinds = (message: string, kind: Part['kind']) => layOut(message)!.parts.filter((p) => p.kind === kind).map((p) => p.text) // prettier-ignore

/** The same values each run. */
function random(seed: number) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const pick = <T>(from: T[]) => from[Math.floor(next() * from.length)]
  const text = () => Array.from({ length: Math.floor(next() * 6) }, () => pick(['a', ' ', '"', '\\', '{', '}', '[', ']', ':', ',', '\n', 'é', '\u2028', 'message'])).join('')
  const value = (depth: number): unknown => {
    const kind = depth > 3 ? 'text' : pick(['text', 'number', 'word', 'list', 'object'])
    if (kind === 'number') return pick([0, -1.5, 1e30, 42])
    if (kind === 'word') return pick([true, false, null])
    if (kind === 'list') return Array.from({ length: Math.floor(next() * 4) }, () => value(depth + 1))
    if (kind === 'object') return Object.fromEntries(Array.from({ length: Math.floor(next() * 4) }, () => [text(), value(depth + 1)]))
    return text()
  }
  return () => (next() < 0.5 ? [value(1)] : { message: text(), a: value(1) })
}

it('lays out JSON as a parser would, whatever is in it', () => {
  const value = random(7)
  for (let i = 0; i < 2000; i++) {
    const v = value()
    for (const written of [JSON.stringify(v), JSON.stringify(v, null, 3)]) expect(textOf(layOut(written)!.parts)).toBe(JSON.stringify(v, null, 2))
  }
})
it('keeps values as the file has them, where a parser would change them', () => {
  const written = ['{"id":12345678901234567890,"n":1.0,"a":1,"a":2,"s":"\\u00e9\\/"}', '{\n  "id": 12345678901234567890,\n  "n": 1.0,\n  "a": 1,\n  "a": 2,\n  "s": "\\u00e9\\/"\n}']
  expect(textOf(layOut(written[0])!.parts)).toBe(written[1])
})
it('tells names and the message apart from other values', () => {
  const message = '{"type":"message","message":"Input: thread created","in":{"message":"other"},"list":["message"]}'
  expect(kinds(message, 'name')).toEqual(['"type"', '"message"', '"in"', '"message"', '"list"'])
  expect(kinds(message, 'message')).toEqual(['"Input: thread created"'])
})
it('keeps what comes before the JSON, and leaves other messages alone', () => {
  expect(layOut(' Sent: {"a":1} ')).toMatchObject({ before: 'Sent: ' })
  for (const other of ['', 'Done', '[main] Done', '{"a":1', '{a:1}', '{"a":1} sent', 'Rule [a]']) expect(layOut(other)).toBeNull()
})
it('loses nothing of a message with more parts than are told apart', () => {
  const v = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`k${i}`, i]))
  const { parts } = layOut(JSON.stringify(v))!
  expect(textOf(parts)).toBe(JSON.stringify(v, null, 2))
  expect(parts.length).toBeLessThan(5010)
})
it('marks what a pattern finds, also over several parts', () => {
  const { parts } = layOut('{"runId":"pz","aa":"a"}')!
  const whole = textOf(parts)
  for (const pattern of [/runId": "pz/g, /a/g, /"/g, /[\s\S]+/g, /x*/g, /nothing/g, null]) {
    const cut = withHits(parts, pattern)
    expect(textOf(cut)).toBe(whole)
    const marked = [...whole].map(() => false)
    if (pattern) for (const m of whole.matchAll(pattern)) marked.fill(true, m.index, m.index + m[0].length)
    expect(cut.flatMap((p) => [...p.text].map(() => p.hit))).toEqual(marked)
  }
})
