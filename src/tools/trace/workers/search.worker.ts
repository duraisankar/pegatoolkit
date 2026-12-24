import { searchEvents, type SearchInput } from '../core/search.ts'

export interface SearchRequest {
  input: SearchInput
  query: string
  worker: number
  workers: number
}
export type SearchMessage = { hits: number[]; events: number } | { error: string }

onmessage = async ({ data: r }: MessageEvent<SearchRequest>) => {
  try {
    await searchEvents(r.input, r.query, r.worker, r.workers, (hits, events) => postMessage({ hits, events }))
  } catch (e) {
    postMessage({ error: (e as Error).name })
  }
}
