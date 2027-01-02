import { expect, it } from 'vitest'
import { countLines, lineOf } from '#tools/json/core/lay.ts'
import { linesOf, placeOf, sameSpot } from '#tools/json/core/text.ts'
import { random } from './helpers.ts'

it('gives the lines of any text', () => {
  for (const text of ['', 'a', '\n', 'é\n\n😀 b\n', '{\n  "a": 1\n}']) {
    const lined = linesOf(text)
    expect(Array.from({ length: countLines(lined) }, (_, i) => lineOf(lined, i))).toEqual(text.split('\n'))
  }
})
it('keeps the caret after the same character when a text is laid out', () => {
  const { below, value } = random(13)
  for (let i = 0; i < 500; i++) {
    const v = value()
    const [before, after] = [JSON.stringify(v), JSON.stringify(v, null, 2)]
    const at = below(before.length + 1)
    const plain = (text: string) => text.replace(/\s/g, '')
    expect(plain(after.slice(0, sameSpot(before, at, after)))).toBe(plain(before.slice(0, at)))
  }
  expect(sameSpot('{"a":1}', 7, '{\n  "a": 1\n}')).toBe(12)
  expect(sameSpot('{"a":1}', 0, '{\n  "a": 1\n}')).toBe(0)
})
it('finds the place of a line and column', () => {
  const text = 'ab\n\ncd'
  expect([placeOf(text, 1, 1), placeOf(text, 2, 1), placeOf(text, 3, 2)]).toEqual([0, 3, 5])
})
