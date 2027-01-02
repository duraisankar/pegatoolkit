import { expect, it } from 'vitest'
import { find, MOST } from '#tools/jwt/core/find.ts'
import { b64, random, tokenOf } from './helpers.ts'

const A = tokenOf('{"sub":"ann"}')
const B = tokenOf('{"sub":"ben"}')
const raws = (text: string) => find(text).tokens.map((t) => t.raw)

it('takes a token by itself, without a note', () => {
  for (const text of [A, ` ${A}\n`, `Bearer ${A}`, `bearer ${A}`, `Authorization: Bearer ${A}`, `"${A}"`]) expect(find(text), text).toEqual({ tokens: [{ raw: A, at: text.indexOf(A), name: '' }], why: '', notes: [] })
})
it('finds every token in a text, whatever is around them, and says that the rest is not read', () => {
  const { next, pick, upTo } = random(5)
  const filler = ['www.example.com', 'login', '1.2.3', 'a.b', '{"a":', '}', '::', 'https://example.com/a.b.c?x=1', 'com.example.Some.Class', '', '-', '10.0.0.1']
  for (let i = 0; i < 500; i++) {
    const tokens = Array.from({ length: 1 + upTo(3) }, (_, n) => tokenOf(`{"n":${i},"i":${n}}`))
    const text = `${pick(filler)} x ${tokens.map((t) => `${pick(['"', ' ', '=', '>', '\t', '('])}${t}${pick(['"', ' ', '&', '<', ')', ', ', '. ', '... '])}${pick(filler)} `).join(next() < 0.5 ? '\n' : ' ')}`
    expect(raws(text), text).toEqual(tokens)
    expect(find(text).tokens.map((t) => t.at)).toEqual(tokens.map((t) => text.indexOf(t)))
    expect(find(text).notes).toEqual(['Only the token is read, not the text around it.'])
  }
})
it('tells the tokens of a response apart by their names', () => {
  const names = (text: string) => find(text).tokens.map((t) => t.name)
  expect(names(JSON.stringify({ access_token: A, id_token: B }))).toEqual(['access_token', 'id_token'])
  expect(names(JSON.stringify(JSON.stringify({ access_token: A, id_token: B })))).toEqual(['access_token', 'id_token'])
  expect(names(`state=1&id_token=${A}&access_token=${B}`)).toEqual(['id_token', 'access_token'])
  expect(names(`got ${A} and ${B}`)).toEqual(['', ''])
  expect(raws(`${A} ${B} ${A}`)).toEqual([A, B])
})
it('joins a token that is broken into lines, and says so', () => {
  for (const width of [20, 64, 76]) {
    const text = A.match(new RegExp(`.{1,${width}}`, 'g'))!
    for (const broken of [text.join('\n'), text.join('\r\n  '), `Bearer ${text.join('\n')}`]) {
      expect(raws(broken)).toEqual([A])
      expect(find(broken).notes[0]).toMatch(/line breaks .* were left out/)
    }
  }
})
it('does not join two tokens on lines of their own', () => {
  expect(raws(`${A}\n${B}`)).toEqual([A, B])
})
it('takes a token that was cut off, with or without the dots of a log', () => {
  const [h, p] = A.split('.')
  expect(raws(`${h}.${p}`)).toEqual([`${h}.${p}`])
  expect(raws(`token ${h}.${p.slice(0, 9)}...`)).toEqual([`${h}.${p.slice(0, 9)}.`])
})
it('takes a token without a signature, and one that is encrypted', () => {
  const none = `${b64('{"alg":"none"}')}.${b64('{}')}.`
  const jwe = `${b64('{"alg":"dir","enc":"A256GCM"}')}..${b64('iv')}.${b64('text')}.${b64('tag')}`
  for (const raw of [none, jwe]) for (const text of [raw, `"t": "${raw}", "u": 1`]) expect(raws(text)).toEqual([raw])
  expect(raws(`See ${jwe}. Then`)).toEqual([jwe])
})
it('takes a token of which one part is damaged', () => {
  const [h, p, s] = A.split('.')
  for (const raw of [`${h.slice(3)}.${p}.${s}`, `${h}.${p.slice(3)}.${s}`]) expect(raws(raw)).toEqual([raw])
})
it('says why there is no token', () => {
  expect(find(' \n')).toEqual({ tokens: [], why: '', notes: [] })
  expect(find('aBcD1234').why).toMatch(/only a reference/)
  expect(find('www.example.com').why).toMatch(/does not decode to JSON/)
  expect(find('no token in here').why).toMatch(/no JWT in this text/)
  expect(find('a'.repeat(MOST + 1)).why).toMatch(/more than 1 MB/)
})
it('lists 100 tokens at most, and says so', () => {
  const text = Array.from({ length: 101 }, (_, i) => tokenOf(`{"i":${i}}`)).join(' ')
  expect(find(text).tokens).toHaveLength(100)
  expect(find(text).notes[1]).toMatch(/first 100/)
  expect(find(text.slice(0, text.lastIndexOf(' '))).notes).toHaveLength(1)
})
it('stays fast with long texts that are almost tokens', () => {
  const start = performance.now()
  for (const c of ['a', '.', 'a.', ' ', '\n', '"', '=', 'a=', 'eyJ.']) find(`x${c.repeat(900_000 / c.length)}x y`)
  expect(performance.now() - start).toBeLessThan(5000)
})
it('leaves out what is joined to the front of a token, as in an address or a cookie', () => {
  for (const before of ['token=', 'id_token=', '/callback/', 'a+', 'x=1/token=']) {
    const { tokens, notes } = find(before + A)
    expect(tokens.map((t) => [t.raw, t.at]), before).toEqual([[A, before.length]])
    expect(notes).toEqual(['Only the token is read, not the text around it.'])
  }
})
