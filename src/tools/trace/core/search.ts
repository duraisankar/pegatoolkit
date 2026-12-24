import type { Trace } from './trace.ts'
import { searchVariants } from './xml-text.ts'

export type SearchInput = Pick<Trace, 'blob' | 'encoding' | 'count' | 'offset' | 'length'>
const BATCH = 4 << 20

/**
 * Case-insensitive search over the raw XML of every event. Workers share the
 * file by striding: worker k of n takes every nth batch, so early hits come
 * from the start of the file whatever the worker count.
 */
export async function searchEvents(
  t: SearchInput, query: string, worker: number, workers: number,
  onBatch: (hits: number[], events: number) => void, stopped: () => boolean = () => false,
): Promise<void> { // prettier-ignore
  const needles = searchVariants(query)
  const decoder = new TextDecoder(t.encoding)
  const found = (s: string) => needles.some((n) => s.includes(n))

  for (let from = 0, batch = 0; from < t.count && !stopped(); batch++) {
    let to = from + 1
    const start = t.offset[from]
    while (to < t.count && t.offset[to] + t.length[to] - start <= BATCH) to++
    if (batch % workers === worker) {
      const end = t.offset[to - 1] + t.length[to - 1]
      const bytes = new Uint8Array(await t.blob.slice(start, end).arrayBuffer())
      const hits: number[] = []
      // Test the whole batch at once; only look closer when something is there.
      if (found(decoder.decode(bytes).toLowerCase())) {
        for (let i = from; i < to; i++) {
          const at = t.offset[i] - start
          if (found(decoder.decode(bytes.subarray(at, at + t.length[i])).toLowerCase())) hits.push(i)
        }
      }
      onBatch(hits, to - from)
    }
    from = to
  }
}
