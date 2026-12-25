import type { LogWriter } from '../writer.ts'

/**
 * A kind of log file. To support another one, write this for it and add it to
 * the list in index.ts; the rest of the viewer works with what it writes.
 */
export interface LogFormat {
  id: string
  label: string
  /** Whether a file is of this kind, from its first bytes. */
  matches: (sample: Uint8Array) => boolean
  /** Where the last entry of a stretch starts, to cut there, or 0 when that is not after the start. The stretch may end inside a line. */
  cut: (bytes: Uint8Array) => number
  /** Reads a stretch of a file, which is read in several. All but the first start with an entry, on line `out.line`. */
  parse: (bytes: Uint8Array, out: LogWriter) => void
}
