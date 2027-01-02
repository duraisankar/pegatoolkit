import { explain } from '#shared/core/failure.ts'
import { WorkerClient } from '#shared/core/worker.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { Opening } from '#shared/ui/opening.svelte.ts'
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
  opening = new Opening()
  /** Why nothing could be opened, for the start page. */
  error = $state('')

  async load(file: File) {
    this.error = ''
    notices.drop('open')
    try {
      const summary = await this.opening.run([file.name], async (told, signal) => {
        told({ size: file.size })
        const client = new WorkerClient<Calls, Progress>(new OpenWorker(), told, signal)
        try {
          return await client.ask('open', file)
        } finally {
          client.close()
        }
      })
      if (summary) this.open = { name: file.name, summary }
    } catch (e) {
      const why = explain(e as Error, FAILURES)
      if (this.open) notices.failed(why, 'open')
      else this.error = why
    }
  }
  close() {
    this.open = null
    this.error = ''
    notices.clear()
  }
}

export const app = new AppState()
