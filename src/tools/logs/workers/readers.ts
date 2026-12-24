import { WorkerClient } from '#shared/core/worker.ts'
import { type Reader, readFile } from '../core/open.ts'
import type { Calls } from './read.worker.ts'
import ReadWorker from './read.worker.ts?worker'

const MOST = 4
/** Below this many bytes, starting workers takes longer than they save. */
const WORTH_IT = 8 << 20

/** Workers that read files at the same time. */
export class Readers {
  #clients: WorkerClient<Calls, number>[] = []

  /** Readers for files of these sizes: a worker each, or this thread when there is little to share. */
  for = (sizes: number[]): Reader[] => {
    const count = Math.min(MOST, sizes.length, (navigator.hardwareConcurrency || 2) - 1)
    if (count < 2 || sizes.reduce((a, b) => a + b, 0) < WORTH_IT) return [readFile]
    return Array.from({ length: count }, () => this.#start())
  }
  /** Ends the workers, which gives back their memory. */
  close() {
    for (const c of this.#clients) c.close()
  }

  #start(): Reader {
    let onRead: (bytes: number) => void
    let stop: (e: unknown) => void
    const client = new WorkerClient<Calls, number>(new ReadWorker(), (bytes) => {
      try {
        onRead(bytes)
      } catch (e) {
        stop(e)
      }
    })
    this.#clients.push(client)
    return (job, told) =>
      new Promise((resolve, reject) => {
        onRead = told
        stop = reject
        client.ask('read', job).then(resolve, reject)
      })
  }
}
