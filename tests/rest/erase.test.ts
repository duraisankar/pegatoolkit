import { beforeEach, expect, it, vi } from 'vitest'

// Stands in for the database of the browser, which Node does not have.
const { db } = vi.hoisted(() => ({ db: { records: new Map<string, unknown>(), only: true, refuses: false, full: false } }))
vi.mock('#tools/rest/ui/store.ts', () => ({
  claim: async () => db.only,
  Store: {
    open: async () => ({
      all: async () => new Map(db.records),
      write: async (changes: Map<string, unknown>) => {
        await new Promise((done) => setTimeout(done, 5))
        if (db.full) throw new Error('full')
        for (const [name, value] of changes) value === undefined ? db.records.delete(name) : db.records.set(name, value)
      },
      clear: async () => {
        if (db.refuses) throw new Error('refused')
        db.records.clear()
      },
    }),
  },
}))

async function start() {
  vi.resetModules()
  const { app } = await import('#tools/rest/ui/state.svelte.ts')
  const { notices } = await import('#shared/ui/notices.svelte.ts')
  await app.start()
  return Object.assign(app, { told: () => notices.list.map((n) => `${n.is}: ${n.text}`) })
}
const wait = () => new Promise((done) => setTimeout(done, 500)) // longer than a change waits to be saved

beforeEach(() => {
  Object.assign(db, { only: true, refuses: false, full: false })
  db.records.clear()
})

it('deletes every record, and changes that waited to be saved do not bring one back', async () => {
  const app = await start()
  app.newCollection()
  app.setKeepSecrets(true)
  app.newRequest()
  await app.erase()
  expect([db.records.size, app.collections.length, app.keepSecrets, app.unsaved]).toEqual([0, 0, false, false])
  await wait()
  expect(db.records.size).toBe(0)
})

it('what the browser did not delete stays on the page, and later changes are saved', async () => {
  const app = await start()
  app.newCollection()
  db.refuses = true
  await expect(app.erase()).rejects.toThrow('refused')
  expect(app.collections.length).toBe(1)
  app.newCollection()
  await wait()
  expect([...db.records.keys()].filter((k) => k.startsWith('collection:')).length).toBe(2)
})

it('deletes nothing and says why when another tab saves', async () => {
  db.records.set('history', [])
  db.only = false
  const app = await start()
  await expect(app.erase()).rejects.toThrow('open in another tab')
  expect(db.records.size).toBe(1)
})

it('says that everything was deleted once the browser did so', async () => {
  const app = await start()
  app.newCollection()
  const deleted = app.forgetAll()
  expect(app.told()).toEqual([])
  await deleted
  expect(app.told()).toEqual(['done: Deleted all collections, environments and the history.'])
  expect([[...db.records.keys()].some((k) => k.startsWith('collection:')), db.records.get('history')]).toEqual([false, []])
})

it('does not say that everything was deleted when the browser still has it', async () => {
  const app = await start()
  app.newCollection()
  await wait()
  db.full = true
  await app.forgetAll()
  expect(app.told()).toEqual([expect.stringMatching(/^failed: The browser did not store/)])
  db.full = false
  app.newCollection()
  await wait()
  expect(app.told()).toEqual([])
})

it('says nothing of deleting when nothing is stored here', async () => {
  db.only = false
  const app = await start()
  app.newCollection()
  await app.forgetAll()
  expect(app.told()).toEqual([])
})

it('says what was imported, and what could not be', async () => {
  const app = await start()
  const collection = { info: { name: 'A', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [] }
  const environment = (name: string, scope: string) => ({ name, values: [], _postman_variable_scope: scope })
  const file = (name: string, made: unknown) => new File([JSON.stringify(made)], name)
  await app.load([file('bad.json', 5)])
  expect([app.told(), app.error]).toEqual([[], expect.stringContaining('bad.json')])
  await app.load([file('a.json', collection), file('dev.json', environment('Dev', 'environment')), file('test.json', environment('Test', 'environment')), file('globals.json', environment('G', 'globals')), file('bad.json', 5)])
  expect(app.told()).toEqual(['done: Imported 1 collection, 2 environments, and globals.', expect.stringMatching(/^failed: .*bad\.json/)])
  expect(app.error).toBe('')
})
