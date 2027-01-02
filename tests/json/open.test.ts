import { expect, it } from 'vitest'
import { EDITABLE, type Opened, readFile } from '#tools/json/core/open.ts'
import { write } from '#tools/json/core/lay.ts'

const open = (...parts: BlobPart[]) => readFile(new Blob(parts))
const textOf = ({ result }: Opened) => (result.is === 'laid' ? new TextDecoder().decode(write(result.laid, null)) : result.problem.why)
const utf16 = (text: string, little: boolean) => {
  const view = new DataView(new ArrayBuffer(text.length * 2))
  for (let i = 0; i < text.length; i++) view.setUint16(i * 2, text.charCodeAt(i), little)
  return view
}

it('opens files in UTF-8 and UTF-16, with a mark at the start or without', async () => {
  const text = '{"a":"é😀"}'
  for (const file of [[text], ['\ufeff', text], [utf16(`\ufeff${text}`, true)], [utf16(`\ufeff${text}`, false)]]) {
    const opened = await open(...file)
    expect(textOf(opened)).toBe(text)
    expect(opened).toMatchObject({ text, guessed: false })
  }
})
it('says when it had to guess the encoding', async () => {
  const opened = await open('{"a":"', new Uint8Array([0xe9]), '"}')
  expect(textOf(opened)).toBe('{"a":"é"}')
  expect(opened.guessed).toBe(true)
})
it('says where a file is wrong, and gives its text to correct it', async () => {
  const { result, text } = await open('{\r\n"a": 1,\r\n}')
  expect(result).toMatchObject({ is: 'wrong', problem: { line: 3, column: 1 } })
  expect(text).toBe('{\n"a": 1,\n}')
})
it('gives no text to edit of a file that is too large for it', async () => {
  const opened = await open(JSON.stringify('x'.repeat(EDITABLE)))
  expect(opened.text).toBeNull()
  expect(textOf(opened)).toHaveLength(EDITABLE + 2)
})
it('says why it can not open what is no JSON file', async () => {
  await expect(open()).rejects.toThrow('This file is empty.')
  await expect(open('PK\u0003\u0004')).rejects.toThrow('This is a zip.')
  await expect(readFile({ size: 101e6 } as Blob)).rejects.toThrow('This file has 101 MB, and up to 100 MB')
})
it('tells how far it is', async () => {
  const told: number[][] = []
  const numbers = `[${'1,'.repeat(5e6)}1]`
  await readFile(new Blob([numbers]), (read, lines) => told.push([read, lines]))
  expect(told.length).toBe(2)
  expect(told[1][0]).toBeGreaterThan(told[0][0])
  expect(told[1][1]).toBeGreaterThan(told[0][1])
})
