import { addFound, type Found, type Plan, planSearch } from '../core/search.ts'
import type { Trace } from '../core/trace.ts'
import { readOpen } from '../workers/search-pool.ts'

/** The marks in a plan change while it runs. Each step makes a new object here, which tells the page to look at them again. */
type State =
  | { is: 'none' }
  | { is: 'wrong'; query: string; why: string }
  | { is: 'running'; query: string; plan: Plan; done: number }
  | { is: 'done'; query: string; plan: Plan }
const NONE: State = { is: 'none' }

/** The search of a trace. The index answers what it can; workers read the file for the rest. */
export class Search {
  #now = $state.raw<State>(NONE)
  #job: AbortController | null = null

  /** The query that was run last. */
  query = $derived(this.#now.is === 'none' ? '' : this.#now.query)
  /** What is wrong with it. */
  error = $derived(this.#now.is === 'wrong' ? this.#now.why : '')
  /** 0 to 1 while running, null when idle. */
  running = $derived(this.#now.is === 'running' ? this.#now.done : null)
  /** What is known of the events, or null without a search. Not derived, as the plan stays the same object while its marks change. */
  get plan(): Plan | null {
    return 'plan' in this.#now ? this.#now.plan : null
  }

  /** Runs a query. True once it is complete, false when there is nothing to run. Rejects when the file can't be read. A search that is stopped gives no answer. */
  async run(t: Trace, query: string): Promise<boolean> {
    const before = this.plan ?? undefined
    this.clear()
    let plan: Plan | null
    try {
      plan = planSearch(t, query, before)
    } catch (e) {
      if ((e as Error).name !== 'QueryError') throw e
      this.#now = { is: 'wrong', query, why: (e as Error).message }
      return false
    }
    if (!plan) return false
    if (plan.events.length > 0) {
      const { signal } = (this.#job = new AbortController())
      try {
        await readOpen(t, plan, this.#follow(query, plan), signal)
      } catch (e) {
        this.clear()
        throw e
      }
    }
    this.#job = null
    this.#now = { is: 'done', query, plan }
    return true
  }
  clear() {
    this.#job?.abort()
    this.#job = null
    this.#now = NONE
  }

  /** Shows what the workers find: the first hits at once, then at most ten times a second. */
  #follow(query: string, plan: Plan) {
    this.#now = { is: 'running', query, plan, done: 0 }
    let read = 0
    let hit = false
    let painted = performance.now()
    return (found: Found) => {
      read += found.to - found.from
      addFound(plan, found)
      const first = !hit && found.hits.some((h) => h.length > 0)
      if (!first && performance.now() - painted <= 100) return
      hit ||= first
      painted = performance.now()
      this.#now = { is: 'running', query, plan, done: read / plan.events.length }
    }
  }
}
