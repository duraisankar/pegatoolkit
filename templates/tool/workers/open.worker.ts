import { report, serve } from '#shared/core/worker.ts'
import { readFile } from '../core/open.ts'

export interface Progress {
  read: number
  found: number
}

/** What the page can ask for. */
const calls = {
  open: (file: File) => readFile(file, (read, found) => report({ read, found } satisfies Progress)),
}
export type Calls = typeof calls

serve(calls)
