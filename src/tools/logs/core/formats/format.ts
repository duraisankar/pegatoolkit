import type { LogWriter } from '../log.ts'

/**
 * A kind of log file. To support another one, write this for it and add it to
 * the list in index.ts; the rest of the viewer works with what it writes.
 */
export interface LogFormat {
  id: string
  label: string
  /** Whether a file is of this kind, from its first bytes. */
  matches: (sample: Uint8Array) => boolean
  /** Reads a whole file. */
  parse: (bytes: Uint8Array, out: LogWriter) => void
}
