import { WorkerClient } from '#shared/core/worker.ts'
import { type Reader, reader } from '../core/open.ts'
import type { Calls } from './read.worker.ts'
import ReadWorker from './read.worker.ts?worker'

const MOST = 4
/** Below this many bytes, more workers save no time worth their memory. */
const WORTH_IT = 200e6

/** Readers for files of these sizes: a worker each, or this one when there is little to share. One processor is left for the page. */
export function readersFor(sizes: number[]): Reader[] {
  const count = Math.min(MOST, sizes.length, navigator.hardwareConcurrency - 1)
  return count < 2 || sizes.reduce((a, b) => a + b, 0) < WORTH_IT ? [reader()] : Array.from({ length: count }, inWorker)
}

function inWorker(): Reader {
  const client = new WorkerClient<Calls>(new ReadWorker())
  return {
    async *read(job) {
      await client.ask('start', job)
      // Asks for one piece ahead, so that reading goes on while the last one is put away.
      const ask = () => {
        const next = client.ask('next')
        next.catch(() => {}) // thrown where it is awaited
        return next
      }
      for (let next = ask(), piece; (piece = await next); yield piece) next = ask()
    },
    close: () => client.close(),
  }
}
