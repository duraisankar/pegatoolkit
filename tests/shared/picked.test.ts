import { expect, it } from 'vitest'
import { picked } from '#shared/ui/picked.ts'

it('gives the files and empties the input, so that the same file can be chosen again', () => {
  const file = new File(['x'], 'a.txt')
  const input = { files: [file], value: 'C:\\fakepath\\a.txt' } as unknown as HTMLInputElement
  expect(picked(input)).toEqual([file])
  expect(input.value).toBe('')
})
