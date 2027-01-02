import { expect, it } from 'vitest'
import { find, MOST_FOUND, patternOf, show } from '#tools/json/core/find.ts'
import { laid, random } from './helpers.ts'

function all(text: string, wanted: string) {
  const search = find(laid(text), wanted)
  for (;;) {
    const { done, value } = search.next()
    if (done) return value
  }
}

it('finds what a plain look at each line finds, in any case', () => {
  const { pick, value } = random(31)
  for (let i = 0; i < 2000; i++) {
    const v = [value(), value()]
    const wanted = pick(['a', 'b', '"', '\\', '": ', '[', '.', 'pyid', 'é', '\\n', '😀', '1', 'null', ',', '],'])
    const lines = JSON.stringify(v, null, 2).split('\n').map((l) => l.trimStart().toLowerCase()) // prettier-ignore
    expect(all(JSON.stringify(v), wanted)).toEqual({ lines: lines.flatMap((l, at) => Array(l.split(wanted).length - 1).fill(at)), more: false })
  }
})

it('finds the same in JSON that is gone through in parts', () => {
  const v = Array.from({ length: 200_000 }, (_, i) => `row ${i}`)
  expect(all(JSON.stringify(v), 'ROW 19999').lines).toEqual([20_000, ...Array.from({ length: 10 }, (_, i) => 199_991 + i)])
  const long = ['x'.repeat(3e6), 'y', 'x'.repeat(3e6)]
  expect(all(JSON.stringify(long), 'y').lines).toEqual([2])
})

it('says when there are more than it goes through', () => {
  const text = JSON.stringify(['a'.repeat(MOST_FOUND), 'a'])
  expect(all(text, 'a')).toMatchObject({ more: true, lines: { length: MOST_FOUND } })
  expect(all(JSON.stringify(['a'.repeat(MOST_FOUND)]), 'a').more).toBe(false)
})

it('cuts a line in pieces that say what they are, and loses nothing', () => {
  const line = '"pyID": "a pyID, apYidb"'
  const { pieces, before, after } = show(line, 6, patternOf('pyid'), 1, 1000)
  expect(pieces.map((p) => p.text).join('')).toBe(line)
  expect(pieces.filter((p) => p.hit).map((p) => [p.text, p.name, p.now])).toEqual([['pyID', true, false], ['pyID', false, true], ['pYid', false, false]]) // prettier-ignore
  expect(pieces.filter((p) => p.name).map((p) => p.text).join('')).toBe('"pyID"') // prettier-ignore
  expect([before, after]).toEqual([0, 0])
  // One that starts in the name and ends after it is marked in both.
  expect(show(line, 6, patternOf('ID": "a'), 0, 1000).pieces.filter((p) => p.now).map((p) => p.text)).toEqual(['ID"', ': "a']) // prettier-ignore
})

it('shows a part of a very long line, with the match in it, and says how much is left out', () => {
  const { below } = random(17)
  for (let i = 0; i < 300; i++) {
    const at = below(5000)
    const line = `"${'😀'.repeat(at)}needle${'x'.repeat(below(5000))}"`
    const shown = show(line, 0, patternOf('needle'), 0, 1000)
    const text = shown.pieces.map((p) => p.text).join('')
    expect(shown.before + text.length + shown.after).toBe(line.length)
    expect(line.slice(shown.before, shown.before + text.length)).toBe(text)
    expect(text.length).toBeLessThanOrEqual(1000)
    expect(text).not.toMatch(/\p{Surrogate}/u)
    expect(shown.pieces.filter((p) => p.now).map((p) => p.text)).toEqual(['needle'])
  }
})
