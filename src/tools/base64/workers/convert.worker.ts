import { move, report, serve } from '#shared/core/worker.ts'
import { convertFile, type Task } from '../core/convert.ts'

/** Bytes that were read. */
export type Progress = { read: number }

/** What the page can ask for. */
const calls = {
  async convert(file: Blob, task: Task) {
    const result = await convertFile(file, task, (read) => report({ read } satisfies Progress))
    return move(result, [result.made.start.buffer])
  },
}
export type Calls = typeof calls

serve(calls)
