import { app } from '../state.svelte.ts'

/** Two events of the open trace being compared. Both choices end with the trace. */
class Pair {
  /** The event chosen first, waiting for a second, or -1. */
  marked = $derived(app.trace ? -1 : -1)
  events: readonly [number, number] | null = $derived(app.trace ? null : null)

  open(a: number, b: number) {
    this.events = [a, b]
    this.marked = -1
    app.panel = 'pair'
  }
  close() {
    this.events = null
    app.panel = 'event'
  }
}
export const pair = new Pair()
