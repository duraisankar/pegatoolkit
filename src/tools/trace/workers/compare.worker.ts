import { type Comparison, compareTraces } from '../core/compare.ts'
import type { Trace } from '../core/trace.ts'

export type CompareMessage = { result: Comparison } | { error: string }

onmessage = ({ data: [left, right] }: MessageEvent<[Trace, Trace]>) => {
  try {
    const result = compareTraces(left, right)
    postMessage({ result } satisfies CompareMessage, { transfer: Object.values(result).map((v) => v.buffer) })
  } catch (e) {
    postMessage({ error: (e as Error).message } satisfies CompareMessage)
  }
}
