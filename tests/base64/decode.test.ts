import { expect, it } from 'vitest'
import { Decoder } from '#tools/base64/core/decode.ts'
import { bytesOf, decode, decodeFile, random, textOf } from './helpers.ts'

it('reads what Node writes, with or without line breaks and =, without a complaint', async () => {
  const { bytes, upTo, pick } = random(5)
  for (let i = 0; i < 1500; i++) {
    const all = Buffer.from(bytes(1 + upTo(200)))
    const url = pick([true, false])
    const end = pick(['\n', '\r\n'])
    const text = all.toString(url ? 'base64url' : 'base64').replace(/.{76}/g, `$&${pick(['', end])}`) + pick(['', end])
    const read = decode(text)
    expect((await bytesOf(read)).equals(all)).toBe(true)
    expect(read.problem).toBeNull()
    // Without - or _ it can't be told that the = is left out on purpose.
    if (!url || /[-_]/.test(text) || all.length % 3 === 0) expect(read.notes, text).toEqual([])
  }
})
it('gives the same for parts of any size, whatever is in the text', () => {
  const { pick, upTo } = random(9)
  const run = (bytes: Uint8Array, size: () => number) => {
    const out: number[] = []
    const decoder = new Decoder((b) => out.push(...b))
    for (let at = 0; at < bytes.length; ) {
      const next = at + size()
      decoder.push(bytes.subarray(at, next))
      at = next
    }
    return { out, ...decoder.end() }
  }
  const seen = new Set<string>()
  for (let i = 0; i < 4000; i++) {
    const body = Array.from({ length: upTo(30) }, () => pick(['QUJD', 'QUJD', 'eA', 'A', ' ', '\n', '\r\n', '+', '-', '_', '=', i % 3 ? '' : '€', i % 3 ? '' : '%'])).join('')
    const pem = pick([true, false])
    const bytes = Buffer.from(pem ? `-----BEGIN A KEY-----\n${body}\n${pick(['-----END A KEY-----\n', '-----END A KEY-----\nmore', ''])}` : body)
    const whole = run(bytes, () => bytes.length)
    // The start, by which a PEM block or data URL is known, always comes at once.
    let first = true
    const parts = run(bytes, () => (first ? ((first = false), 24) : 1 + upTo(5)))
    expect(parts, bytes.toString()).toEqual(whole)
    for (const note of whole.notes) seen.add(note.slice(0, 20))
    if (whole.problem) seen.add(whole.problem.why)
  }
  expect(seen.size).toBeGreaterThan(8)
})
it('shows nothing that a plain reading of the characters does not give', async () => {
  const { pick, upTo } = random(21)
  for (let i = 0; i < 3000; i++) {
    const text = Array.from({ length: 1 + upTo(20) }, () => pick([...'AZaz09+/-_\n'])).join('')
    const signs = text.replace(/\n/g, '')
    if (!signs) continue
    const bits = [...signs].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(c === '-' ? '+' : c === '_' ? '/' : c).toString(2).padStart(6, '0')).join('')
    const expected = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2))
    const read = decode(text)
    expect([...(await bytesOf(read))], text).toEqual(expected)
    expect(read.notes.some((n) => /not complete/.test(n))).toBe(signs.length % 4 === 1)
    expect(read.notes.some((n) => /belong to no byte/.test(n))).toBe(signs.length % 4 > 1 && /1/.test(bits.slice(expected.length * 8)))
    expect(read.notes.some((n) => /two kinds/.test(n))).toBe(/[+/]/.test(text) && /[-_]/.test(text))
  }
})
it.each([
  ['QUJD!', 1, 5, '"!" is not a Base64 character.'],
  ['QUJD\r\nQU€D', 2, 3, '"€" is not a Base64 character.'],
  ['QUJD\n\n  😀', 3, 3, '"😀" is not'],
  ['QUJD\u200bQUJD', 1, 5, 'An invisible character (U+200B) is not'],
  ['\ufeffQUJD', 1, 1, 'An invisible character (U+FEFF)'],
  ['QUI%3D', 1, 4, '%3D is ='],
  ['eyJh.eyJi', 1, 5, 'JWT decoder'],
  ['data:text/plain,hello', 1, 5, 'only those with ;base64'],
  ['data:text/plain;base64,QUJD\n"', 2, 1, '""" is not'],
  ['QQ==QQ==', 1, 5, 'There is more after the ='],
  ['-----BEGIN A-----\nProc-Type: 4', 2, 10, '":" is not a Base64 character.'],
  ['====', 1, 1, 'There is no Base64'],
  ['data:;base64,', 1, 1, 'There is no Base64'],
])('says what does not belong in it, and where: %j', (text, line, column, why) => {
  const { problem } = decode(text)
  expect(problem).toMatchObject({ line, column })
  expect(problem!.why).toContain(why)
})
it.each([
  ['QUI', 'AB', 'It has no = at the end.'],
  ['QQ', 'A', 'It has no == at the end.'],
  ['QQ=', 'A', 'It ends with 1 =, where two belong.'],
  ['QUJD=', 'ABC', 'It ends with 1 =, where none belongs.'],
  ['QR==', 'A', 'bits that belong to no byte'],
  ['QUJDQ', 'ABC', 'It is not complete'],
  ['QUJD QUJD', 'ABCABC', 'It has spaces within a line'],
  ['-----BEGIN A-----\nQUJD\n', 'ABC', 'The line with END A is missing'],
  ['-----BEGIN A-----\nQUJD\n-----END B-----', 'ABC', 'There is more after the first A'],
  ['-----BEGIN A-----\nQUJD\n-----END A-----\n-----BEGIN A-----\nQUJD\n-----END A-----', 'ABC', 'Only the first is decoded'],
])('reads %j, and says what is unusual', async (text, expected, note) => {
  const read = decode(text)
  expect(read.problem).toBeNull()
  expect(await textOf(read)).toBe(expected)
  expect(read.notes).toHaveLength(1)
  expect(read.notes[0]).toContain(note)
})
it('reads data URLs and PEM blocks without a complaint', async () => {
  for (const [text, type, block] of [
    ['data:image/png;base64,QUJD', 'image/png', null],
    [' DATA:text/plain;charset=utf-8;base64,QUJD\n', 'text/plain', null],
    ['data:;base64,QUJD', 'text/plain', null],
    ['-----BEGIN PUBLIC KEY-----\r\nQUJD\r\n-----END PUBLIC KEY-----\r\n', null, 'PUBLIC KEY'],
    ['  QUJD  \n  QUJD  ', null, null],
  ] as const) {
    const read = decode(text)
    expect(read).toMatchObject({ problem: null, notes: [], type, block })
    expect(await textOf(read)).toMatch(/^(ABC)+$/)
  }
})
it('reads a file in several parts, in UTF-8 or UTF-16, with a mark at the start', async () => {
  const all = Buffer.from(random(2).bytes(3_500_000))
  const text = all.toString('base64').replace(/.{76}/g, '$&\r\n')
  for (const file of [text, `\ufeff${text}`, Buffer.from(`\ufeff${text}`, 'utf16le')]) {
    const read = await decodeFile(file as BlobPart)
    expect(read).toMatchObject({ problem: null, notes: [] })
    expect((await bytesOf(read)).equals(all)).toBe(true)
  }
})
it('tells the place of a mistake far into a file', async () => {
  const lines = Array.from({ length: 60_000 }, () => 'QUJD'.repeat(19))
  lines[55_554] = `${'QUJD'.repeat(10)}*`
  expect((await decodeFile(lines.join('\n'))).problem).toEqual({ line: 55_555, column: 41, why: '"*" is not a Base64 character.' })
})
