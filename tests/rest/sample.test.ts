import { expect, it, vi } from 'vitest'
import { sampleCollection } from '#tools/rest/core/sample.ts'
import { isFolder, type Node, readExport, writeExport } from '#tools/rest/core/postman.ts'
import { prepare } from '#tools/rest/core/prepare.ts'
import { countRemoved, withoutSecrets } from '#tools/rest/core/secrets.ts'
import { lookupIn } from '#tools/rest/core/variables.ts'

const { db } = vi.hoisted(() => ({ db: { records: new Map<string, unknown>() } }))
vi.mock('#tools/rest/ui/store.ts', () => ({ claim: async () => true, Store: { open: async () => ({ all: async () => new Map(db.records), write: async () => {}, clear: async () => {} }) } }))

async function start(records: Record<string, unknown> = {}) {
  db.records = new Map(Object.entries(records))
  vi.resetModules()
  const { app } = await import('#tools/rest/ui/state.svelte.ts')
  await app.start()
  return app
}
const chains = (node: Node, above: Node[] = []): Node[][] => (isFolder(node) ? node.item!.flatMap((n) => chains(n, [...above, node])) : [[...above, node]])

it('every sample request can be sent as it is, and only to the service that the page names', () => {
  // As it is after a reload, when secrets were not stored.
  const sample = withoutSecrets(sampleCollection())
  expect(countRemoved(sample)).toBe(0)
  const sent = chains(sample).map((chain) => prepare(chain, lookupIn(null, sample, null), () => undefined))
  expect(sent.length).toBe(8)
  for (const { ready, problems, notes } of sent) {
    expect([problems, notes]).toEqual([[], []])
    expect(ready!.url).toMatch(/^https:\/\/httpbin\.org\//)
  }
  expect(sent[1].ready!.url).toBe('https://httpbin.org/anything/cases/C-1001?view=summary')
  expect(sent[6].ready!.headers).toEqual([['Authorization', 'Basic c2FtcGxlOnNhbXBsZQ==']])
})

it('the sample collection is the same after it was exported and imported', async () => {
  const sample = sampleCollection()
  const { collections, notes } = await readExport(new Blob([writeExport(sample)]), 'sample.json')
  expect([collections, notes]).toEqual([[sample], []])
})

it('loading the sample requests sends nothing, shows the first and says where they go', async () => {
  const fetched = vi.spyOn(globalThis, 'fetch')
  const app = await start()
  expect(app.blank).toBe(true)
  app.trySample()
  expect([app.blank, app.shown?.node.name, app.sending, app.history.length]).toEqual([false, 'URL parameters', null, 0])
  expect(app.notes).toEqual([expect.stringContaining('httpbin.org')])
  expect(fetched).not.toHaveBeenCalled()
  app.remove(app.collections[0], app.collections[0].doc)
  expect([app.blank, app.notes]).toEqual([true, []])
  fetched.mockRestore()
})

it('the start page is there while there is no request, also when other things are kept', async () => {
  const kept = { collections: ['a'], environments: ['e'], environment: 'e', keepSecrets: false }
  const environment = { name: 'Dev', values: [] }
  const past = { at: 0, collection: null, environment: '', node: { name: 'Old', request: { method: 'GET' } }, status: 200, ms: 1 }
  const empty = { info: { name: 'A' }, item: [{ name: 'Folder', item: [] }] }
  const app = await start({ kept, 'environment:e': environment, 'collection:a': empty, history: [past] })
  expect(app.blank).toBe(true)
  await app.load([new File(['5'], 'bad.json')])
  expect(app.error).toContain('bad.json')
  const globals = new File([JSON.stringify({ name: 'G', values: [], _postman_variable_scope: 'globals' })], 'globals.json')
  await app.load([globals, globals])
  const { notices } = await import('#shared/ui/notices.svelte.ts')
  expect([app.blank, app.notes]).toEqual([true, []])
  expect(notices.list.map((n) => n.text)).toContainEqual(expect.stringContaining('There are globals already'))
  app.showPast(app.history[0])
  expect([app.blank, app.error]).toEqual([false, ''])

  const some = await start({ kept, 'collection:a': { info: { name: 'A' }, item: [{ name: 'Folder', item: [{ name: 'Get', request: { method: 'GET' } }] }] } })
  expect([some.shown, some.blank]).toEqual([null, false])
})
