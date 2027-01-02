// Node's own Base64 says what is right.
import { expect, it } from 'vitest'
import { convertText } from '#tools/base64/core/convert.ts'
import { Encoder, type Form } from '#tools/base64/core/encode.ts'
import { encodeFile, random, textOf } from './helpers.ts'

const broken = (text: string, length: number, end: string) => text.match(new RegExp(`.{1,${length}}`, 'g'))?.join(end) ?? ''
const EXPECTED: Record<Form, (b: Buffer) => string> = {
  standard: (b) => b.toString('base64'),
  url: (b) => b.toString('base64url'),
  data: (b) => `data:image/png;base64,${b.toString('base64')}`,
  mime: (b) => broken(b.toString('base64'), 76, '\r\n'),
  pem: (b) => broken(b.toString('base64'), 64, '\n'),
}
const FORMS = Object.keys(EXPECTED) as Form[]

it.each(FORMS)('writes the same as Node for bytes of any length, in parts of any size: %s', (form) => {
  const { bytes, upTo } = random(7)
  for (let length = 0; length < 400; length++) {
    const all = bytes(length)
    let text = ''
    const encoder = new Encoder(form, 'image/png', (b) => (text += Buffer.from(b).toString()))
    for (let at = 0; at < length; ) {
      const next = at + upTo(90)
      encoder.push(all.subarray(at, next))
      at = next
    }
    encoder.end()
    expect(text).toBe(EXPECTED[form](Buffer.from(all)))
  }
})
it.each(FORMS)('writes a file that is read in several parts: %s', async (form) => {
  const all = random(3).bytes(5_000_003)
  const made = await encodeFile(all, form, 'image/png')
  expect((await textOf(made)) === EXPECTED[form](Buffer.from(all))).toBe(true)
  expect(made.read).toBe(all.length)
})
it('writes text as UTF-8', async () => {
  const text = 'Zoë, 😀 and \u0000'
  expect(await textOf(convertText(text, { to: 'encode', form: 'standard', type: '' }))).toBe(Buffer.from(text).toString('base64'))
})
it('names a file without a known type as plain bytes in a data URL', async () => {
  expect(await textOf(await encodeFile('a', 'data'))).toBe('data:application/octet-stream;base64,YQ==')
})
it('says why it can not open a file', async () => {
  await expect(encodeFile('')).rejects.toThrow('This file is empty.')
})
