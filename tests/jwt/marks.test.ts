import { expect, it } from 'vitest'
import { find } from '#tools/jwt/core/find.ts'
import { marksOf } from '#tools/jwt/core/marks.ts'
import { b64, random, tokenOf } from './helpers.ts'

/** What is coloured, without the space that line breaks bring. */
const coloured = (text: string, at = 0) => marksOf(text, find(text).tokens[at]).flatMap((m) => (m.part ? [[m.part, m.text.replace(/\s/g, '')]] : []))
const partsOf = (token: string) => token.split('.').flatMap((text, i) => (text ? [[['header', 'payload', 'signature'][i], text]] : []))

it('colours the three parts of the chosen token and nothing else, and loses nothing of the text', () => {
  const { next, pick, upTo } = random(3)
  const around = ['', ' ', '\n', 'Bearer ', 'e', 'eyJ ', '"a":"', '...', '{"x": ', 'www.example.com ', '😀 ']
  for (let i = 0; i < 1000; i++) {
    const tokens = Array.from({ length: 1 + upTo(2) }, (_, n) => tokenOf(`{"n":${i},"i":${n}}`))
    // No lone word on a line after the last token: that could be the rest of it, and is read so.
    const text = tokens.map((t) => `${pick(around)}${pick([' ', '"', '='])}${t}${pick([' ', '"', '\n'])}`).join(next() < 0.5 ? '\n' : ' ') + pick(['', ' ', '...', '😀 ', '\n'])
    tokens.forEach((token, at) => {
      expect(marksOf(text, find(text).tokens[at]).map((m) => m.text).join(''), text).toBe(text) // prettier-ignore
      expect(coloured(text, at), text).toEqual(partsOf(token))
    })
  }
})
it('colours a token that is broken into lines at any width', () => {
  const token = tokenOf('{"sub":"ann"}')
  for (let width = 1; width < 90; width++) {
    for (const [start, end] of [['', ''], ['\n Bearer ', '\n'], ['"', '"']]) { // prettier-ignore
      const text = start + token.match(new RegExp(`.{1,${width}}`, 'g'))!.join('\r\n  ') + end
      expect(marksOf(text, find(text).tokens[0]).map((m) => m.text).join('')).toBe(text) // prettier-ignore
      expect(coloured(text), text).toEqual(partsOf(token))
    }
  }
})
it('colours what there is of a token that is not signed or was cut off', () => {
  const [h, p] = tokenOf('{}').split('.')
  for (const text of [`${h}.${p}`, `${h}.${p}.`]) expect(coloured(text)).toEqual(partsOf(text))
})
it('colours only the header of an encrypted token, as no more is decoded', () => {
  const header = b64('{"alg":"dir","enc":"A256GCM"}')
  expect(coloured(`${header}.a2V5.aXY.dGV4dA.dGFn`)).toEqual([['header', header]])
})
it('colours nothing without a token', () => {
  expect(marksOf('www.example.com', undefined)).toEqual([{ text: 'www.example.com', part: null }])
  expect(marksOf('', undefined)).toEqual([])
})
