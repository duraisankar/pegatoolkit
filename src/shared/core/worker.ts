/**
 * Questions from a page to its worker, and the answers. The worker passes its
 * functions to `serve`; the page calls them through a `WorkerClient`, which
 * takes their names, arguments and results from the same type.
 */
export type Calls = Record<string, (...args: never[]) => unknown>

interface Question {
  id: number
  call: string
  args: unknown[]
}
type Answer =
  /** Its code has loaded. */
  | { started: true }
  | { progress: unknown }
  | { id: number; value: unknown }
  | { id: number; error: { name: string; message: string } }
  /** A newer question of the same kind came before this one was started. */
  | { id: number; dropped: true }

const post = (a: Answer, transfer: Transferable[] = []) => postMessage(a, { transfer })

const moved = new WeakMap<object, Transferable[]>()
/** Marks an answer whose buffers go to the asker without a copy. The worker can't use them after. */
export function move<T extends object>(value: T, buffers: Transferable[]): T {
  moved.set(value, buffers)
  return value
}

/** Tells the page how far a long call is. */
export const report = (progress: unknown) => post({ progress })

/** In the worker: answers with these functions, one at a time. Of the calls to `latest`, only the newest that waits is run. */
export function serve<C extends Calls>(calls: C, latest?: keyof C & string) {
  async function run({ id, call, args }: Question) {
    try {
      const value = await calls[call](...(args as never[]))
      post({ id, value }, moved.get(value as object))
    } catch (e) {
      const { name, message } = e as Error
      post({ id, error: { name, message } })
    }
  }

  let turn = Promise.resolve()
  const queue = (q: () => Question | null) =>
    void (turn = turn.then(() => {
      const next = q()
      if (next) return run(next)
    }))

  // Lets the questions that already wait come in, and replace each other, before one is run.
  let waiting: Question | null = null
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () =>
    queue(() => {
      const next = waiting
      waiting = null
      return next
    })

  onmessage = ({ data }: MessageEvent<Question>) => {
    if (data.call !== latest) return queue(() => data)
    if (waiting) post({ id: waiting.id, dropped: true })
    waiting = data
    port2.postMessage(null)
  }
  post({ started: true })
}

const NOT_LOADED = 'Part of this site could not be loaded. It may have been updated since you opened this page. Check your connection, reload the page and try again.'

/** The answer to a question that was replaced by a newer one. */
export class Dropped extends Error {}

/** In the page: asks a worker that uses `serve`. */
export class WorkerClient<C extends Calls, Progress = never> {
  #worker: Worker
  #next = 0
  #started = false
  #waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>()
  /** Why the worker ended by itself, or null while it runs. */
  #failure: Error | null = null

  /** `signal` closes it, as `close` does. */
  constructor(worker: Worker, onprogress?: (p: Progress) => void, signal?: AbortSignal) {
    this.#worker = worker
    signal?.addEventListener('abort', () => this.close())
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('started' in data) return void (this.#started = true)
      if ('progress' in data) return onprogress?.(data.progress as Progress)
      const call = this.#waiting.get(data.id)
      this.#waiting.delete(data.id)
      if ('value' in data) call?.resolve(data.value as never)
      else if ('dropped' in data) call?.reject(new Dropped())
      else call?.reject(Object.assign(new Error(data.error.message), { name: data.error.name }))
    }
    // A worker that runs out of memory ends without an answer, and never gives one again.
    // One that never started has no code: a new version of the site has other files, and a page that was open before asks for the old ones.
    worker.onerror = (e) => {
      this.#failure = this.#started
        ? Object.assign(new Error(e.message || 'out of memory'), { name: 'RangeError' })
        : Object.assign(new Error(NOT_LOADED), { name: 'FileError' }) // no real one, as the log viewer skips a file for those
      for (const { reject } of this.#waiting.values()) reject(this.#failure)
      this.#waiting.clear()
    }
  }

  ask<K extends keyof C & string>(call: K, ...args: Parameters<C[K]>): Promise<Awaited<ReturnType<C[K]>>> {
    return new Promise((resolve, reject) => {
      if (this.#failure) return reject(this.#failure)
      const id = this.#next++
      this.#waiting.set(id, { resolve, reject })
      this.#worker.postMessage({ id, call, args } satisfies Question)
    })
  }

  /** Ends the worker. Questions that still wait are never answered, so what follows them does not run. */
  close() {
    this.#worker.onmessage = null // an answer may be on its way
    this.#worker.terminate()
  }
}
