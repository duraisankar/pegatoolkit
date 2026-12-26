import { beforeEach, expect, it, vi } from 'vitest'
import { hitRows, type Leaf, searchEvents, type SearchInput } from '#tools/trace/core/search.ts'
import { indexTrace } from '#tools/trace/core/source.ts'
import { Search } from '#tools/trace/ui/search.svelte.ts'
import { step } from './helpers.ts'

type Mode = 'works' | 'dies' | 'can not read' | 'hangs'
const workers = vi.hoisted(() => ({ mode: 'works' as string, running: 0 }))
vi.mock('#tools/trace/workers/search.worker.ts?worker', () => ({
  /** Does the work of the worker in this thread. */
  default: class {
    onmessage: (e: { data: unknown }) => void = () => {}
    onerror: (e: { message: string }) => void = () => {}
    constructor() {
      workers.running++
    }
    postMessage({ id, args }: { id: number; args: [SearchInput, Leaf[], number, number] }) {
      const say = (data: unknown) => this.onmessage?.({ data })
      say({ started: true })
      if (workers.mode === 'dies') setTimeout(() => this.onerror({ message: '' }))
      else if (workers.mode === 'can not read') setTimeout(() => say({ id, error: { name: 'NotReadableError', message: 'gone' } }))
      else if (workers.mode === 'works') searchEvents(...args, (progress) => say({ progress })).then(() => say({ id, value: undefined }))
    }
    ended = false
    terminate() {
      if (!this.ended) workers.running--
      this.ended = true
    }
  },
}))
const use = (mode: Mode) => (workers.mode = mode)

const trace = indexTrace(new Blob([`<tracelog>${[step('Begin', 1, { StepMethod: 'Obj-Open' }), step('End', 1, { StepMethod: 'Obj-Open' })].join('\n')}</tracelog>`]), 'x')
beforeEach(() => {
  use('works')
  workers.running = 0
})

it('reads the file for what the index can not answer, and is then done', async () => {
  const [t, search] = [await trace, new Search()]
  const end = search.run(t, 'Obj-Open')
  expect([search.query, search.running]).toEqual(['Obj-Open', 0])
  expect(await end).toBe(true)
  expect([search.running, [...hitRows(t, search.plan!, 'table')], workers.running]).toEqual([null, [1, 1], 0])
})

it('says what is wrong with a query, and lists everything meanwhile', async () => {
  const search = new Search()
  expect(await search.run(await trace, '"open')).toBe(false)
  expect([search.query, search.error, search.plan]).toEqual(['"open', 'A quote is not closed.', null])
})

it.each([
  ['dies', 'RangeError'],
  ['can not read', 'NotReadableError'],
] as const)('is over when a worker %s, and says why', async (mode, name) => {
  use(mode)
  const search = new Search()
  await expect(search.run(await trace, 'Obj-Open')).rejects.toMatchObject({ name })
  expect([search.query, search.running, search.plan, workers.running]).toEqual(['', null, null, 0])
})

it('a new query stops the workers of the one before', async () => {
  const [t, search] = [await trace, new Search()]
  use('hangs')
  search.run(t, 'one')
  use('works')
  expect(await search.run(t, 'Obj-Open')).toBe(true)
  expect([search.query, workers.running]).toEqual(['Obj-Open', 0])
})
