import { move, report, serve } from '#shared/core/worker.ts'
import { indexTrace } from '../core/source.ts'
import { arraysOf, type Trace } from '../core/trace.ts'

export interface Progress {
  read: number
  size: number
  found: number
}

const calls = {
  async index(file: File): Promise<Trace> {
    const trace = await indexTrace(file, file.name, (read, size, found) => report({ read, size, found } satisfies Progress))
    return move(trace, arraysOf(trace).map((a) => a.buffer))
  },
}
export type Calls = typeof calls

serve(calls)
