/** Reads a file. Code in core/ knows nothing of the page, so tests and scripts can run it too. */
import { FileError } from '#shared/core/zip.ts'

export interface Summary {
  lines: number
}

export async function readFile(file: Blob, onProgress?: (read: number, lines: number) => void): Promise<Summary> {
  let read = 0
  let lines = 0
  let last = 10
  const reader = file.stream().getReader()
  for (let r; !(r = await reader.read()).done; ) {
    for (const byte of r.value) if (byte === 10) lines++
    last = r.value[r.value.length - 1]
    read += r.value.length
    onProgress?.(read, lines)
  }
  if (read === 0) throw new FileError('This file is empty.') // its message is shown to the user as it is
  return { lines: last === 10 ? lines : lines + 1 }
}
