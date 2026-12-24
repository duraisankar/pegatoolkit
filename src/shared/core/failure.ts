/** Why a file could not be read, in words for the user. The error may come from a worker, so only its name tells what it is. */
export function explain(e: { name: string; message: string }, says: { moved: string; full: string; what: string }): string {
  if (e.name === 'FileError') return e.message // see zip.ts
  if (e.name === 'NotReadableError' || e.name === 'NotFoundError') return says.moved
  if (e.name === 'RangeError' || e.name === 'QuotaExceededError') return says.full
  return `${says.what} could not be read (${e.name}: ${e.message}).`
}
