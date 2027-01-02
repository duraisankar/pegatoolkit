import { expect, it } from 'vitest'
import { countLines, lineOf, nameIn, sizeOf, textBetween, write } from '#tools/json/core/lay.ts'
import { laid, random, written } from './helpers.ts'

it('lays out JSON as a parser would, whatever is in it and however it was written', () => {
  const { value } = random(7)
  for (let i = 0; i < 3000; i++) {
    const v = value()
    for (const text of [JSON.stringify(v), JSON.stringify(v, null, 3), ` ${JSON.stringify(v, null, '\t').replaceAll('\n', '\r\n ')}\n`]) {
      for (const indent of ['  ', '    ', '\t'] as const) expect(written(text, indent)).toBe(JSON.stringify(v, null, indent))
      expect(written(text, null)).toBe(JSON.stringify(v))
    }
  }
})

it('keeps values as they are written, where a parser would change them', () => {
  const text = '{"id":12345678901234567890,"n":1.0,"e":1E+05,"a":1,"a":2,"s":"\\u00e9\\/","__proto__":0}'
  expect(written(text, null)).toBe(text)
  expect(written(text)).toBe('{\n  "id": 12345678901234567890,\n  "n": 1.0,\n  "e": 1E+05,\n  "a": 1,\n  "a": 2,\n  "s": "\\u00e9\\/",\n  "__proto__": 0\n}')
})

it('gives each line, where it is closed, and how large all of it is', () => {
  const { value } = random(23)
  for (let i = 0; i < 1000; i++) {
    const v = value()
    const made = laid(JSON.stringify(v))
    const lines = JSON.stringify(v, null, 1).split('\n')
    expect(countLines(made)).toBe(lines.length)
    lines.forEach((line, at) => {
      const text = line.trimStart()
      expect(lineOf(made, at)).toBe(text)
      expect(made.depths[at]).toBe(line.length - text.length)
      const closes = /[{[]$/.test(line) ? lines.findIndex((l, k) => k > at && l.length - l.trimStart().length === made.depths[at]) : 0
      expect(made.ends[at]).toBe(closes)
    })
    for (const indent of ['  ', '    ', '\t', null] as const) expect(sizeOf(made, indent)).toBe(write(made, indent).length)
  }
})

it('tells a name from a text that looks like one', () => {
  expect(nameIn('"a": 1')).toBe(3)
  expect(nameIn('"a\\": \\\\": {')).toBe(9)
  expect(nameIn('"a: 1",')).toBe(0)
  expect(nameIn('"\\": ",')).toBe(0)
  expect(nameIn('12')).toBe(0)
})

it('gives the text between any two places', () => {
  const { below, value } = random(5)
  for (let i = 0; i < 1000; i++) {
    const v = [value(), value()]
    const made = laid(JSON.stringify(v))
    const whole = JSON.stringify(v, null, 2)
    const lines = whole.split('\n')
    const places = [0, 1].map(() => {
      const line = below(lines.length)
      const at = below(lines[line].length + 1)
      return { line, at, offset: lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0) + at }
    })
    const [from, to] = places.sort((a, b) => a.offset - b.offset)
    expect(textBetween(made, '  ', from, to, 1e6)).toBe(whole.slice(from.offset, to.offset))
  }
  const made = laid('["aaaaaaaaaa","b"]')
  expect(textBetween(made, '  ', { line: 0, at: 0 }, { line: 3, at: Infinity }, 5)).toBeNull()
})

it('lays out JSON that is nested very deep, and refuses what would take too much room', () => {
  const deep = 20_000
  const made = laid('['.repeat(deep) + ']'.repeat(deep))
  expect(countLines(made)).toBe(2 * deep - 1)
  expect(new TextDecoder().decode(write(made, null))).toBe('['.repeat(deep) + ']'.repeat(deep))
  expect(() => write(made, '    ')).toThrow('nested very deep')
  expect(() => laid('['.repeat(70_000))).toThrow('65,535 levels')
})
