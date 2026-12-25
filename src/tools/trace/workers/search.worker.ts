import { report, serve } from '#shared/core/worker.ts'
import { type Leaf, searchEvents, type SearchInput } from '../core/search.ts'

const calls = {
  /** Reads this worker's share of the events, and reports each `Found`. */
  search: (input: SearchInput, leaves: Leaf[], worker: number, workers: number) => searchEvents(input, leaves, worker, workers, report),
}
export type Calls = typeof calls

serve(calls)
