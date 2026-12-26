import { expect, it } from 'vitest'
import { type Calls, Dropped, WorkerClient } from '#shared/core/worker.ts'

/** Stands in for a worker. The test plays its part. */
class Fake {
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: ((e: { message: string }) => void) | null = null
  asked: { id: number; call: string; args: unknown[] }[] = []
  ended = false
  postMessage = (q: { id: number; call: string; args: unknown[] }) => void this.asked.push(q)
  terminate = () => void (this.ended = true)
  say = (data: unknown) => this.onmessage?.({ data })
}
interface Sums extends Calls {
  add: (a: number, b: number) => number
}
function client(signal?: AbortSignal) {
  const worker = new Fake()
  const told: unknown[] = []
  return { worker, told, client: new WorkerClient<Sums, number>(worker as unknown as Worker, (p) => told.push(p), signal) }
}
/** Whether a promise is settled by now. */
const settled = (p: Promise<unknown>) => Promise.race([p.then(() => true, () => true), new Promise((r) => setTimeout(r, 5, false))]) // prettier-ignore

it('gives each question its own answer, in any order', async () => {
  const { worker, told, client: c } = client()
  const [a, b] = [c.ask('add', 1, 2), c.ask('add', 3, 4)]
  worker.say({ progress: 0.5 })
  worker.say({ id: 1, value: 7 })
  worker.say({ id: 0, value: 3 })
  expect([await a, await b, told]).toEqual([3, 7, [0.5]])
})

it('passes on why a call failed, and that a newer one replaced it', async () => {
  const { worker, client: c } = client()
  const [a, b] = [c.ask('add', 1, 2), c.ask('add', 3, 4)]
  worker.say({ id: 0, error: { name: 'QueryError', message: 'No.' } })
  worker.say({ id: 1, dropped: true })
  await expect(a).rejects.toMatchObject({ name: 'QueryError', message: 'No.' })
  await expect(b).rejects.toBeInstanceOf(Dropped)
})

it('a worker that died fails what waits and what is asked later, so that nothing waits for ever', async () => {
  const { worker, client: c } = client()
  worker.say({ started: true })
  const waiting = c.ask('add', 1, 2)
  worker.onerror!({ message: '' })
  await expect(waiting).rejects.toMatchObject({ name: 'RangeError', message: 'out of memory' })
  await expect(c.ask('add', 1, 2)).rejects.toMatchObject({ name: 'RangeError' })
})

it('a worker whose code is gone, as after a deploy, asks for a reload and does not blame the memory', async () => {
  const { worker, client: c } = client()
  const waiting = c.ask('add', 1, 2)
  worker.onerror!({ message: '' })
  await expect(waiting).rejects.toMatchObject({ name: 'FileError', message: expect.stringContaining('reload the page') })
})

it('a signal ends the worker, and no answer follows', async () => {
  const stop = new AbortController()
  const { worker, client: c } = client(stop.signal)
  const waiting = c.ask('add', 1, 2)
  stop.abort()
  worker.say({ id: 0, value: 3 })
  expect(worker.ended).toBe(true)
  expect(await settled(waiting)).toBe(false)
})
