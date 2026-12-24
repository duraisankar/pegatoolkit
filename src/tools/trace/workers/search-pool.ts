import type { Trace } from '../core/trace.ts'
import type { SearchMessage, SearchRequest } from './search.worker.ts'
import SearchWorker from './search.worker.ts?worker'

/** Searches every event in up to four workers. Returns a function that stops them. */
export function startSearch(t: Trace, query: string, onMessage: (m: SearchMessage) => void): () => void {
  const workers = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))
  const { blob, encoding, count, offset, length } = t
  const running: Worker[] = []
  for (let worker = 0; worker < workers; worker++) {
    const w = new SearchWorker()
    running.push(w)
    w.onmessage = ({ data }: MessageEvent<SearchMessage>) => onMessage(data)
    w.postMessage({ input: { blob, encoding, count, offset, length }, query, worker, workers } satisfies SearchRequest)
  }
  return () => running.forEach((w) => w.terminate())
}
