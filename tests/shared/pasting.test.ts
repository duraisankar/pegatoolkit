import { expect, it } from 'vitest'
import { pastedText } from '#shared/core/pasting.ts'

const clipboard = (text: string, ...names: string[]) => ({
  files: names.map((name) => new File(['x'], name)) as unknown as FileList,
  getData: (type: string) => (type === 'text/plain' ? text : '<b>other</b>'),
})

it('takes the text as it is', () => {
  for (const text of ['{"a":1}', ' a\r\n\tb ', 'image.png']) expect(pastedText(clipboard(text))).toBe(text)
})
it('takes the text and not the picture that comes with it, as from Excel', () => {
  expect(pastedText(clipboard('{"a":1}\r\n', 'image.png'))).toBe('{"a":1}\r\n')
})
it('takes nothing from a picture or from files, whose names are no text that was copied', () => {
  expect(pastedText(clipboard('', 'image.png'))).toBeNull()
  expect(pastedText(clipboard('a.json', 'a.json'))).toBeNull()
  expect(pastedText(clipboard('a.json\rb.pdf', 'a.json', 'b.pdf'))).toBeNull()
  expect(pastedText(clipboard('/home/ann/a.json', 'a.json'))).toBeNull()
})
it('tells an empty clipboard apart from one without text', () => {
  expect(pastedText(clipboard(''))).toBe('')
  expect(pastedText(null)).toBe('')
})
