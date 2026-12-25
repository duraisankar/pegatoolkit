import { WorkerClient } from '#shared/core/worker.ts'
import { type Found, inputOf, type Plan } from '../core/search.ts'
import type { Trace } from '../core/trace.ts'
import type { Calls } from './search.worker.ts'
import SearchWorker from './search.worker.ts?worker'

/** Reads the events that a plan leaves open, in up to four workers. Done once all have read their share, unless `signal` stops them. */
export async function readOpen(t: Trace, plan: Plan, onFound: (found: Found) => void, signal: AbortSignal): Promise<void> {
  const workers = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))
  const input = inputOf(t, plan)
  const clients = Array.from({ length: workers }, () => new WorkerClient<Calls, Found>(new SearchWorker(), onFound, signal))
  try {
    await Promise.all(clients.map((c, worker) => c.ask('search', input, plan.leaves, worker, workers)))
  } finally {
    for (const c of clients) c.close()
  }
}
