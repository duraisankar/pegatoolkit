/** From a file or a text to JSON that is laid out, or to what is wrong with it. */
import { release } from '#shared/core/release.ts'
import { FileError, readBlob } from '#shared/core/zip.ts'
import { type Bytes, check, locate, type Problem } from './check.ts'
import { type Laid, lay } from './lay.ts'

/** The text field of the browser gets slow with more, in characters and in lines. */
export const EDITABLE = 1e6
export const EDITABLE_LINES = 50_000
/** It is held in memory while it is shown, unlike a trace or a log. */
export const LARGEST = 100e6

export type Result = { is: 'laid'; laid: Laid } | { is: 'wrong'; problem: Problem }
export interface Opened {
  result: Result
  /** The text, when it is short enough to edit. */
  text: string | null
  /** Whether it was not UTF-8, so that the encoding was a guess. */
  guessed: boolean
}

function read(bytes: Bytes, onProgress?: (read: number, lines: number) => void): Result {
  const found = check(bytes, onProgress)
  return 'why' in found ? { is: 'wrong', problem: locate(bytes, found) } : { is: 'laid', laid: lay(bytes, found) }
}

/** Editors can put a mark at the start, which is not part of the JSON. */
const withoutMark = (b: Bytes) => (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? b.subarray(3) : b)

export const readText = (text: string): Result => read(withoutMark(new TextEncoder().encode(text)))

/** Whether the bytes are UTF-8. In parts, as a text takes up to twice the memory. */
function isUtf8(b: Bytes): boolean {
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const part = 4 << 20
  try {
    for (let i = 0; i < b.length; i += part) decoder.decode(b.subarray(i, i + part), { stream: true })
    decoder.decode()
    return true
  } catch {
    return false
  }
}
const recode = (b: Bytes, encoding: string) => new TextEncoder().encode(new TextDecoder(encoding).decode(b))

export async function readFile(file: Blob, onProgress?: (read: number, lines: number) => void): Promise<Opened> {
  if (file.size === 0) throw new FileError('This file is empty.')
  if (file.size > LARGEST) throw new FileError(`This file has ${Math.ceil(file.size / 1e6).toLocaleString('en')} MB, and up to ${LARGEST / 1e6} MB can be opened.`)
  const whole = new Uint8Array(file.size)
  let at = 0
  for await (const chunk of readBlob(file)) {
    whole.set(chunk, at)
    at += chunk.length
  }
  if (whole[0] === 0x50 && whole[1] === 0x4b && whole[2] === 3 && whole[3] === 4) throw new FileError('This is a zip. Unzip it first, then open the JSON file inside.')

  let bytes = withoutMark(whole)
  let guessed = false
  if (whole[0] === 0xff && whole[1] === 0xfe) bytes = recode(whole, 'utf-16le')
  else if (whole[0] === 0xfe && whole[1] === 0xff) bytes = recode(whole, 'utf-16be')
  else if (!isUtf8(bytes)) {
    bytes = recode(bytes, 'windows-1252')
    guessed = true
  }
  const result = read(bytes, onProgress)
  // As a text field has them, so that both count the same lines.
  const text = bytes.length <= EDITABLE ? new TextDecoder().decode(bytes).replace(/\r\n?/g, '\n') : null
  release(bytes)
  return { result, text, guessed }
}
