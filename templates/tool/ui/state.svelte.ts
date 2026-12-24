import { explain } from '#shared/core/failure.ts'
import { WorkerClient } from '#shared/core/worker.ts'
import type { Summary } from '../core/open.ts'
import type { Calls, Progress } from '../workers/open.worker.ts'
import OpenWorker from '../workers/open.worker.ts?worker'

const FAILURES = {
  moved: 'The file moved or changed on disk. Open it again.',
  full: 'The browser ran out of memory for this file. Close other tabs, then try again.',
  what: 'The file',
}

/** What every part of the page shares. A feature with state of its own keeps it in its own *.svelte.ts file. */
class AppState {
  open = $state.raw<{ name: string; summary: Summary } | null>(null)
  loading = $state.raw<{ name: string; read: number; size: number; events: number } | null>(null)
  error = $state('')
  #opening: WorkerClient<Calls, Progress> | null = null

  async load(file: File) {
    this.cancelLoad()
    this.error = ''
    const { name, size } = file
    this.loading = { name, size, read: 0, events: 0 }
    const client = (this.#opening = new WorkerClient<Calls, Progress>(new OpenWorker(), (p) => (this.loading = { name, size, read: p.read, events: p.lines })))
    try {
      const summary = await client.ask('open', file)
      if (this.#opening === client) this.open = { name, summary }
    } catch (e) {
      if (this.#opening === client) this.error = explain(e as Error, FAILURES)
    } finally {
      if (this.#opening === client) this.cancelLoad()
    }
  }
  cancelLoad() {
    this.#opening?.close()
    this.#opening = null
    this.loading = null
  }
  close() {
    this.open = null
    this.error = ''
  }
}

export const app = new AppState()
