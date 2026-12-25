import { type Found, type Leaf, searchEvents, type SearchInput } from '../core/search.ts'

export interface SearchRequest {
  input: SearchInput
  leaves: Leaf[]
  worker: number
  workers: number
}
export type SearchMessage = Found | { error: string }

onmessage = async ({ data: r }: MessageEvent<SearchRequest>) => {
  try {
    await searchEvents(r.input, r.leaves, r.worker, r.workers, (found) => postMessage(found satisfies SearchMessage))
  } catch (e) {
    postMessage({ error: (e as Error).name } satisfies SearchMessage)
  }
}
