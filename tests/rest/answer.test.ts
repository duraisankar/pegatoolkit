import { expect, it } from 'vitest'
import { type Answer, fileName, readAnswer, show, SHOWN } from '#tools/rest/core/answer.ts'

const answer = (body: BlobPart, type = '', url = 'https://a.example.com/cases'): Answer => ({ status: 200, statusText: 'OK', url, redirected: false, headers: type ? [['content-type', type]] : [], body: new Blob([body]), ms: 1 })
const textOf = (s: ReturnType<typeof show>) => s.parts!.map((p) => p.text).join('')

it('shows JSON laid out with its values as they came, and the text itself when asked', () => {
  const text = '{"id":12345678901234567890,"a":[1.0,"x"],"a":null}'
  expect(textOf(show(text, true)).replace(/\s/g, '')).toBe(text)
  expect(textOf(show(text, false))).toBe(text)
  expect(show(text, false).json).toBe(true)
  expect(textOf(show('Error {"a":1}', true))).toBe('Error {"a":1}')
})

it('says how much there is when it shows only the start', () => {
  const s = show('x'.repeat(SHOWN + 5), true)
  expect([textOf(s).length, s.cutFrom]).toEqual([SHOWN, SHOWN + 5])
  const list = show(`[${'1,'.repeat(SHOWN)}1]`, true)
  expect(textOf(list)).toHaveLength(SHOWN)
  expect(list.cutFrom).toBeGreaterThan(SHOWN)
})

it('reads the text in its encoding, and takes nothing else for text', async () => {
  const latin = new Uint8Array([0x5a, 0x6f, 0xeb])
  expect(await readAnswer(answer(latin, 'text/plain; charset="ISO-8859-1"'))).toBe('Zoë')
  expect(await readAnswer(answer(latin, 'text/plain'))).toBe(null)
  expect(await readAnswer(answer('Zoë', 'text/plain; charset=made-up'))).toBe('Zoë')
  expect(await readAnswer(answer('%PDF', 'application/pdf'))).toBe(null)
  expect(await readAnswer(answer(''))).toBe('')
})

it('names a saved body after its address and type', () => {
  expect(fileName(answer('', 'application/json; charset=utf-8'))).toBe('cases.json')
  expect(fileName(answer('', 'application/pdf', 'https://a.example.com/x/a%2Fb'))).toBe('a_b.pdf')
  expect(fileName(answer('', 'text/plain', 'https://a.example.com/report.csv?x=1'))).toBe('report.csv')
  expect(fileName(answer('', '', 'https://a.example.com/'))).toBe('response.bin')
})
