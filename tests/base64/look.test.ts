import { expect, it } from 'vitest'
import { convertText, endingOf, looksEncoded, peek, SHOWN } from '#tools/base64/core/convert.ts'
import { fits, show, viewOf } from '#tools/base64/core/look.ts'
import { zip } from '../shared/zip.ts'
import { bytesOf, decode, decodeFile, encodeFile, random, textOf } from './helpers.ts'

const b64 = (b: string | Uint8Array) => Buffer.from(b as string).toString('base64')
const bytes = (...b: number[]) => Uint8Array.from(b)
const shown = (b: string | Uint8Array) => {
  const { look, made } = decode(b64(b))
  return [viewOf(look), show(made.start, viewOf(look))]
}

it('shows bytes as text only when they are text', () => {
  expect(shown('Zoë\r\n\t😀')).toEqual(['utf-8', 'Zoë\r\n\t😀'])
  expect(shown(Buffer.from('\ufeffZoë', 'utf16le'))).toEqual(['utf-16le', 'Zoë'])
  expect(shown('\ufeffZoë')).toEqual(['utf-8', 'Zoë'])
  expect(shown(bytes(0x5a, 0xeb))).toEqual(['hex', '00000000  5a eb                                            Z.'])
  expect(shown('a\0b')[0]).toBe('hex')
  expect(shown('%PDF-1.7 text')[0]).toBe('hex')
})
it('finds a byte that is no text at the end of a long one', async () => {
  const long = new Uint8Array(4_000_000).fill(65)
  expect(viewOf((await decodeFile(b64(long))).look)).toBe('utf-8')
  long[3_999_999] = 0xe9
  expect(viewOf((await decodeFile(b64(long))).look)).toBe('hex')
})
it('lists every byte in hex', () => {
  const all = random(4).bytes(1000)
  const lines = show(all, 'hex').split('\n')
  expect(lines.map((l) => parseInt(l.slice(0, 8), 16))).toEqual(Array.from({ length: 63 }, (_, i) => i * 16))
  expect(Buffer.from(lines.map((l) => l.slice(10, 57)).join('').replace(/ /g, ''), 'hex').equals(Buffer.from(all))).toBe(true)
})
it('says whether the bytes fit the encoding that was chosen', () => {
  expect(fits(bytes(0x5a, 0xeb), 'utf-8')).toBe(false)
  expect(fits(bytes(0x5a, 0xeb), 'windows-1252')).toBe(true)
  expect(show(bytes(0x5a, 0xeb), 'windows-1252')).toBe('Zë')
  expect(fits(bytes(0x5a, 0xc3), 'utf-8', true)).toBe(true) // the rest of the character follows
})
it('shows only the start of much, without half a character at the end, and has all of it to save', async () => {
  const text = `a${'é'.repeat(SHOWN)}`
  const read = await decodeFile(b64(text))
  expect(show(read.made.start, 'utf-8', true)).toBe(`a${'é'.repeat(SHOWN / 2 - 1)}`)
  expect((await textOf(read)) === text).toBe(true)
})
it('gives a decoded file the ending of what it is', async () => {
  const ending = (b: string | Uint8Array) => endingOf(decode(b64(b)))
  expect(await ending('hello')).toBe('txt')
  expect(await ending(bytes(1, 2, 3))).toBe('bin')
  expect(await ending('%PDF-1.7')).toBe('pdf')
  expect(await ending(bytes(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10))).toBe('png')
  const zipped = async (...names: string[]) => ending(new Uint8Array(await zip(Object.fromEntries(names.map((n) => [n, 'x']))).arrayBuffer()))
  expect(await zipped('a.txt')).toBe('zip')
  expect(await zipped('[Content_Types].xml', 'word/document.xml')).toBe('docx')
  expect(await zipped('[Content_Types].xml', 'xl/workbook.xml')).toBe('xlsx')
  expect(await ending('PK\u0003\u0004 damaged')).toBe('zip')
})

it('takes for Base64 what decodes to text or a known file', async () => {
  for (const text of ['SGVsbG8=', b64('{"a":"ä"}'), b64('x'.repeat(50_000)), `${b64('hello there, more text').slice(0, 20)}\r\n${b64('hello there, more text').slice(20)}`, 'data:image/png;base64,AAAA', `-----BEGIN A-----\n${b64(random(1).bytes(9000))}\n-----END A-----`, b64('%PDF-1.7\0\0'.padEnd(9000, '\xff'))]) expect(looksEncoded(text), text.slice(0, 60)).toBe(true)
  const file = new Blob([Buffer.from(`\ufeff${b64('long text '.repeat(2000))}`, 'utf16le')])
  expect(looksEncoded(await peek(file), true)).toBe(true)
})
it('does not take words, ids or hashes for Base64', () => {
  for (const text of ['', 'Open', 'password', 'administrator', 'ORGWORK', 'Hello there everyone', '{"a":1}', 'd41d8cd98f00b204e9800998ecf8427e', '12345678', '0123456789012345', 'eyJhbGciOiJIUzI1NiJ9.e30.abcd', 'PegaRULESPegaRULES', 'https://example.com/prweb']) expect(looksEncoded(text), text).toBe(false)
})
it('gives back any bytes after both ways', async () => {
  const { bytes: make, upTo, pick } = random(33)
  for (let i = 0; i < 300; i++) {
    const all = make(1 + upTo(500))
    const text = await textOf(await encodeFile(all, pick(['standard', 'url', 'data', 'mime', 'pem'])))
    const read = decode(text)
    expect(read.problem).toBeNull()
    expect((await bytesOf(read)).equals(Buffer.from(all))).toBe(true)
  }
  expect(convertText('a', { to: 'encode', form: 'url', type: '' })).toMatchObject({ is: 'encoded', read: 1 })
})
