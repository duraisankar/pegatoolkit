import { move, report, serve } from '#shared/core/worker.ts'
import { type Opened, readFile } from '../core/open.ts'

export interface Progress {
  read: number
  found: number
}

/** What the page can ask for. */
const calls = {
  async open(file: Blob): Promise<Opened> {
    const opened = await readFile(file, (read, found) => report({ read, found } satisfies Progress))
    if (opened.result.is === 'wrong') return opened
    const { bytes, starts, depths, ends } = opened.result.laid
    return move(opened, [bytes.buffer, starts.buffer, depths.buffer, ends.buffer])
  },
}
export type Calls = typeof calls

serve(calls)
