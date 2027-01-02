import { expect, it } from 'vitest'
import { readText } from '#tools/json/core/open.ts'
import { random } from './helpers.ts'

const parses = (text: string) => {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}
const problem = (text: string) => {
  const result = readText(text)
  if (result.is === 'laid') throw new Error(`Found nothing wrong with ${text}`)
  return result.problem
}

it('takes and refuses the same as a parser, whatever is damaged', () => {
  const { below, pick, value } = random(11)
  let right = 0
  for (let i = 0; i < 20_000; i++) {
    let text = JSON.stringify(value(), null, pick([0, 1, '\t']))
    for (let n = below(3); n > 0; n--) {
      const at = below(text.length + 1)
      const put = pick(['', '', '"', '\\', '{', '}', '[', ']', ',', ':', '0', '1', '-', '+', '.', 'e', 'E5', 'u12', '\\u00e9', 'true', 'nul', ' ', '\n', '\r', '\t', '\u00a0', '/', "'", 'é', '😀'])
      text = text.slice(0, at) + put + text.slice(at + below(3))
    }
    text = text.replace(/\p{Surrogate}/gu, '') // a cut can leave half a character, which no file has
    const ok = readText(text).is === 'laid'
    expect(ok, JSON.stringify(text)).toBe(parses(text))
    if (ok) right++
  }
  expect(right).toBeGreaterThan(5000)
  expect(right).toBeLessThan(15_000)
})

it.each(['0', '-0', '1.50', '1e5', '1E+05', '-0.0e-0', '""', '"\\u00E9\\/\\b"', 'true', ' null ', '[]', '{}', '[ ]', '{\n}', '\r\n[\t1 , 2 ]'])('takes %j', (text) => {
  expect(parses(text)).toBe(true)
  expect(readText(text).is).toBe('laid')
})

// Where it is, and what it says.
it.each<[string, number, number, string]>([
  ['{\n  "a": 1,\n}', 3, 1, 'comma before this }'],
  ['[1, 2,]', 1, 7, 'comma before this ]'],
  ['{\n  "a": 1\n  "b": 2\n}', 3, 3, 'A comma is missing before this.'],
  ['[{} {}]', 1, 5, 'A comma is missing before this.'],
  ['[1 2]', 1, 4, 'A comma or ] is expected here, not 2.'],
  ["{'a': 1}", 1, 2, 'double quotes, not single'],
  ['{“a”: 1}', 1, 2, 'curly quote'],
  ['{a: 1}', 1, 2, 'A name needs double quotes'],
  ['{"a": abc}', 1, 7, 'A text needs double quotes'],
  ['{"a" 1}', 1, 6, 'needs a colon'],
  ['{"a": }', 1, 7, 'A value is expected here, not }.'],
  ['{1: 2}', 1, 2, 'A name is expected here, not 1.'],
  ['[True]', 1, 2, 'Write true in small letters'],
  ['[NaN]', 1, 2, 'JSON has no NaN'],
  ['[01]', 1, 2, "can't start with 0"],
  ['[+1]', 1, 2, "can't start with +"],
  ['[.5]', 1, 2, 'digit before the point'],
  ['[1.]', 1, 4, 'digit is missing'],
  ['[-]', 1, 3, 'digit is missing'],
  ['["a\nb"]', 1, 4, 'goes over the end of the line'],
  ['["a\tb"]', 1, 4, 'written as \\t'],
  ['["a\u0001"]', 1, 4, 'Write it as \\u0001'],
  ['["C:\\Temp"]', 1, 5, 'write two'],
  ['["\\u12x4"]', 1, 3, 'four digits'],
  ['["a', 1, 2, 'no closing quote'],
  ['["a\\', 1, 2, 'no closing quote'],
  ['{\n  "a": [1,\n  2', 3, 4, 'the [ on line 2 is not closed'],
  ['{\n"a": [1}', 2, 8, 'the [ on line 2 is still open'],
  ['{"a": 1} {"a": 2}', 1, 10, 'complete before this'],
  ['[1, // one\n2]', 1, 5, "can't have comments"],
  ['[1 /* one */]', 1, 4, "can't have comments"],
  ['[1,\u00a02]', 1, 4, 'no-break space (U+00A0)'],
  ['[\u200b1]', 1, 2, 'the character U+200B'],
  ['  \n ', 2, 2, 'only space'],
  ['', 1, 1, 'only space'],
])('says what is wrong with %j', (text, line, column, why) => {
  expect(parses(text)).toBe(false)
  expect(problem(text)).toMatchObject({ line, column, why: expect.stringContaining(why) })
})

it('counts lines and columns as an editor does', () => {
  for (const end of ['\n', '\r\n', '\r']) expect(problem(`{${end}"a": 1,${end}${end}"é😀": x}`)).toMatchObject({ line: 4, column: 8 })
})

it('shows the line around a problem, and says when there is more of it', () => {
  expect(problem('[1,\n  22, é, 3\n]')).toMatchObject({ before: '  22, ', here: 'é', after: ', 3', cut: [false, false] })
  const long = `["${'é'.repeat(5000)}", x, "${'y'.repeat(5000)}"]`
  const { before, here, after, column, cut } = problem(long)
  expect(long.slice(column - 1 - before.length, column + after.length)).toBe(before + here + after)
  expect(here).toBe('x')
  expect(cut).toEqual([true, true])
  expect(problem('[1')).toMatchObject({ before: '[1', here: '', after: '' })
})
