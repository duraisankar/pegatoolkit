import { expect, it } from 'vitest'
import { readFile } from '#tools/sample/core/open.ts'

it('counts lines, with or without a line break at the end', async () => {
  expect(await readFile(new Blob(['a\nb']))).toEqual({ lines: 2 })
  expect(await readFile(new Blob(['a\nb\n']))).toEqual({ lines: 2 })
})

it('says that a file is empty', async () => {
  await expect(readFile(new Blob([]))).rejects.toThrow('This file is empty.')
})
