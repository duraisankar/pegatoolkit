import { move, report, serve } from '#shared/core/worker.ts'
import { buffersOf } from '../core/log.ts'
import { type Job, readFile } from '../core/open.ts'

/** Reads one of several files, for log.worker.ts. */
const calls = {
  async read(job: Job) {
    const done = await readFile(job, report)
    return move(done, done.parts.flatMap(buffersOf))
  },
}
export type Calls = typeof calls

serve(calls)
