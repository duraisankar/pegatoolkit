import { expect, it } from 'vitest'
import { Opening, type Told } from '#shared/ui/opening.svelte.ts'

/** A job that the test ends. */
function job() {
  const end = {} as { resolve: (v: string) => void; reject: (e: Error) => void }
  const promise = new Promise<string>((resolve, reject) => Object.assign(end, { resolve, reject }))
  const seen = {} as { told: Told; signal: AbortSignal }
  const run = (told: Told, signal: AbortSignal) => (Object.assign(seen, { told, signal }), promise)
  return { ...end, seen, run }
}

it('says how far it is, and is over once the answer is here', async () => {
  const opening = new Opening()
  const { run, seen, resolve } = job()
  const answer = opening.run(['a.log'], run)
  seen.told({ read: 5, size: 10 })
  expect(opening.now).toEqual({ names: ['a.log'], at: 0, read: 5, size: 10, found: 0, downloading: false })
  resolve('done')
  expect(await answer).toBe('done')
  expect(opening.now).toBe(null)
})

it('cancelling stops the job and gives null, whatever the job does then', async () => {
  const opening = new Opening()
  const { run, seen, reject } = job()
  const answer = opening.run(['a.log'], run)
  opening.cancel()
  reject(new Error('stopped'))
  seen.told({ read: 5 })
  expect(await answer).toBe(null)
  expect(seen.signal.aborted).toBe(true)
  expect(opening.now).toBe(null)
})

it('opening something else ends the job before, which no longer changes what is shown', async () => {
  const opening = new Opening()
  const [a, b] = [job(), job()]
  const first = opening.run(['a.log'], a.run)
  const second = opening.run(['b.log'], b.run)
  a.seen.told({ read: 5 })
  a.resolve('a')
  expect(await first).toBe(null)
  expect(opening.now).toMatchObject({ names: ['b.log'], read: 0 })
  b.resolve('b')
  expect(await second).toBe('b')
})

it('cancelling later can not end what was opened', async () => {
  const opening = new Opening()
  const { run, seen, resolve } = job()
  const answer = opening.run(['a.log'], run)
  resolve('open')
  await answer
  opening.cancel()
  expect(seen.signal.aborted).toBe(false)
  seen.told({ read: 9 })
  expect(opening.now).toBe(null)
})

it('a job that fails is over too', async () => {
  const opening = new Opening()
  const { run, reject } = job()
  const answer = opening.run(['a.log'], run)
  reject(new Error('Damaged.'))
  await expect(answer).rejects.toThrow('Damaged.')
  expect(opening.now).toBe(null)
})
