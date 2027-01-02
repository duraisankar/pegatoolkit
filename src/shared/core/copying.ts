import { FileError } from './zip.ts'

/** More would freeze the page it is pasted into, and is far more than an AI assistant reads. */
export const MAX_COPY = 10e6

/** Refuses to copy too much text, before it is read, and says what to do `instead`. */
export function checkCopy(size: number, max = MAX_COPY, instead = 'Narrow the search, or export a text file instead.') {
  if (size > max) throw new FileError(`This is ${(size / 1e6).toFixed(1)} MB of text, and up to ${max / 1e6} MB can be copied. ${instead}`)
}
