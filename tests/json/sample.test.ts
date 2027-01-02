import { expect, it } from 'vitest'
import { SAMPLE } from '#tools/json/core/sample.ts'
import { laid, written } from './helpers.ts'

it('has a sample that is valid, on one line, and the same once it is laid out', () => {
  expect(SAMPLE).not.toContain('\n')
  expect(laid(SAMPLE).ends.length).toBeGreaterThan(50)
  expect(written(SAMPLE, null)).toBe(SAMPLE)
})
it('has a sample with numbers that a parser would change', () => {
  for (const number of ['12345678901234567890', '1250.00']) {
    expect(written(SAMPLE)).toContain(`: ${number},`)
    expect(JSON.stringify(JSON.parse(SAMPLE))).not.toContain(number)
  }
})
