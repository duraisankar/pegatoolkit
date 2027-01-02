import { expect, it } from 'vitest'
import { convertText, looksEncoded } from '#tools/base64/core/convert.ts'
import { SAMPLE } from '#tools/base64/core/sample.ts'
import { decode, textOf } from './helpers.ts'

it('has a sample that the start page takes for Base64, and that is the same once it is decoded and encoded again', async () => {
  expect(looksEncoded(SAMPLE)).toBe(true)
  const made = decode(SAMPLE)
  const text = await textOf(made)
  expect([made.problem, made.notes]).toEqual([null, []])
  expect(text).toBe(Buffer.from(SAMPLE, 'base64').toString())
  expect(text).toContain('"label": "Loan for a café"')
  expect(await textOf(convertText(text, { to: 'encode', form: 'standard', type: '' }) as typeof made)).toBe(SAMPLE)
})
