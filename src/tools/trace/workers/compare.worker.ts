import { move, serve } from '#shared/core/worker.ts'
import { compareTraces } from '../core/compare.ts'
import type { Trace } from '../core/trace.ts'

const calls = {
  compare(left: Trace, right: Trace) {
    const result = compareTraces(left, right)
    return move(result, Object.values(result).map((v) => v.buffer)) // prettier-ignore
  },
}
export type Calls = typeof calls

serve(calls)
