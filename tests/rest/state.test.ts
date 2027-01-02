import { beforeEach, expect, it, vi } from 'vitest'
import type { Node } from '#tools/rest/core/postman.ts'

// Stand in for the database and the network, which Node does not have or need here.
const { fresh, now, net } = vi.hoisted(() => {
  const fresh = () => ({ records: new Map<string, unknown>(), full: false, writes: [] as string[][] })
  return { fresh, now: { db: fresh() }, net: { sent: [] as { url: string; answer: (text: string) => void }[] } }
})
/** Each test has its own, as a page of the last one may still save. */
let db = now.db
vi.mock('#tools/rest/ui/store.ts', () => ({
  claim: async () => true,
  Store: {
    open: async (db = now.db) => ({
      all: async () => structuredClone(db.records),
      write: async (changes: Map<string, unknown>) => {
        if (db.full) throw new Error('full')
        db.writes.push([...changes.keys()])
        for (const [name, value] of changes) value === undefined ? db.records.delete(name) : db.records.set(name, structuredClone(value))
      },
      clear: async () => db.records.clear(),
    }),
  },
}))
vi.mock('#tools/rest/ui/send.ts', () => ({
  send: ({ url }: { url: string }, signal: AbortSignal) =>
    new Promise((done, fail) => {
      const answer = (text: string) => done({ status: 200, statusText: 'OK', url, redirected: false, headers: [['content-type', 'application/json']], body: new Blob([text]), ms: 1 })
      net.sent.push({ url, answer })
      signal.addEventListener('abort', () => fail(new DOMException('', 'AbortError')))
    }),
}))
const saved = vi.hoisted(() => ({ files: [] as Blob[] }))
vi.mock('#shared/ui/download.ts', () => ({ download: (file: Blob) => void saved.files.push(file) }))

async function start() {
  vi.resetModules()
  const { app } = await import('#tools/rest/ui/state.svelte.ts')
  const { notices } = await import('#shared/ui/notices.svelte.ts')
  await app.start()
  return Object.assign(app, { told: () => notices.list.map((n) => n.text).join(' ') })
}
const soon = () => new Promise((done) => setTimeout(done, 20))
beforeEach(() => {
  db = now.db = fresh()
  net.sent = []
  saved.files = []
})

const request = (name: string, more: Partial<Node> = {}): Node => ({ name, request: { method: 'GET', url: { raw: `https://a.example.com/${name}` } }, ...more })
const file = (item: Node[], name = 'Cases') => new File([JSON.stringify({ info: { name, schema: '' }, item, variable: [{ key: 'v', value: '1' }] })], `${name}.json`)
const example = (body: string) => ({ name: 'E', body, header: [] })
const textOf = (v: unknown) => JSON.stringify(v instanceof Map ? [...v] : v)

it('a request from the history is saved to a new collection, and not that collection to itself', async () => {
  const app = await start()
  const node = request('sent')
  app.showPast({ at: 1, status: 200, ms: 1, collection: null, environment: '', node })
  app.keep()
  expect(app.collections.map((c) => c.doc.item.map((n) => n.name))).toEqual([['sent']])
  expect(app.shown!.node.name).toBe('sent')
})

it.each(['erase', 'forgetAll'] as const)('a request that is being sent does not come back after %s', async (way) => {
  const app = await start()
  await app.load([file([request('slow')])])
  app.show(app.collections[0], app.collections[0].doc.item[0])
  const sending = app.send()
  await app[way]()
  net.sent[0].answer('{}')
  await sending
  app.save()
  await soon()
  expect([app.history, app.result, app.sending]).toEqual([[], null, null])
  expect(textOf(db.records)).not.toContain('slow')
})

it('deleting the history keeps the request that is being sent out of it, but shows its answer', async () => {
  const app = await start()
  await app.load([file([request('slow')])])
  app.show(app.collections[0], app.collections[0].doc.item[0])
  const sending = app.send()
  app.clearHistory()
  net.sent[0].answer('{}')
  await sending
  expect([app.history.length, app.result?.is]).toEqual([0, 'answer'])
  const again = app.send()
  await soon()
  net.sent[1].answer('{}')
  await again
  expect(app.history.length).toBe(1)
})

it('a token is stored with the request that it was fetched for, wherever the user is by then', async () => {
  const app = await start()
  app.setKeepSecrets(true)
  const auth = { type: 'oauth2', oauth2: [{ key: 'accessTokenUrl', value: 'https://a.example.com/token' }, { key: 'clientId', value: 'c' }, { key: 'clientSecret', value: 's' }] } // prettier-ignore
  await app.load([file([request('a', { request: { ...request('a').request, auth } })], 'A'), file([request('b')], 'B')])
  const [a, b] = app.collections
  app.show(a, a.doc.item[0])
  app.save()
  await soon()
  const getting = app.getToken(a.doc.item[0].request!.auth!, new AbortController().signal)
  app.show(b, b.doc.item[0])
  net.sent[0].answer('{"access_token":"fresh1"}')
  expect((await getting).failed).toBe(false)
  app.save()
  await soon()
  expect(textOf(db.records)).toContain('fresh1')
})

it('gives each note once, however many files it is about', async () => {
  const app = await start()
  const odd = request('a', { request: { url: { raw: 'https://a.example.com/?a=1', query: [{ key: 'b', value: '2' }] } } })
  const globals = () => new File([JSON.stringify({ name: 'G', values: [], _postman_variable_scope: 'globals' })], 'g.json')
  await app.load([file([odd]), file([odd]), globals(), globals(), globals()])
  expect(app.notes.length).toBe(2)
})

it.each([false, true])('never stores the body of an example, and says so, also when secrets are kept: %s', async (keep) => {
  const app = await start()
  app.setKeepSecrets(keep)
  await app.load([file([{ name: 'F', item: [request('a', { response: [example('hidden1'), example('')] })] }])])
  expect(app.notes.join()).toContain('Cases: the body of 1 saved example is not stored')
  app.save()
  await soon()
  expect(textOf(db.records)).toContain('https://a.example.com/a')
  expect(textOf(db.records)).not.toContain('hidden')

  const exported = async (from: typeof app, secrets: boolean) => (from.export(from.collections[0].doc, secrets), [await saved.files.at(-1)!.text(), from.told()])
  let [text, told] = await exported(app, false)
  expect([text.includes('hidden1'), text.includes('bodyRemoved')]).toEqual([false, false])
  expect(told).toContain('the body of 1 saved example is left out')
  ;[text, told] = await exported(app, true)
  expect([text.includes('hidden1'), told.includes('example')]).toEqual([true, false])
  ;[text, told] = await exported(await start(), true)
  expect([text.includes('hidden1'), text.includes('bodyRemoved')]).toEqual([false, false])
  expect(told).toContain('the body of 1 saved example is missing')
})

it('writes only the request that was edited, and has all again on the next visit', async () => {
  const app = await start()
  await app.load([file([request('a'), { name: 'F', auth: { type: 'noauth' }, item: [request('b'), request('c')] }, request('d')])])
  app.save()
  await soon()
  expect(db.records.size).toBe(6) // four requests, the collection and the list of them
  const [of] = app.collections
  const folder = of.doc.item[1]
  const next = async (change: () => void) => {
    db.writes = []
    change()
    app.save()
    await soon()
    const visit = await start()
    expect(textOf($plain(visit.collections.map((c) => c.doc)))).toBe(textOf($plain(app.collections.map((c) => c.doc))))
    return db.writes.flat()
  }
  const edit = (node: Node) => ((node.name += '!'), app.edited(of, node))
  expect(await next(() => edit(folder.item![0]))).toEqual([expect.stringMatching(/^request:/)])
  expect(await next(() => edit(folder))).toEqual([`collection:${of.id}`])
  expect((await next(() => app.move(of, folder.item![0], 1))).length).toBe(1)
  expect((await next(() => app.duplicate(of, folder))).length).toBe(3)
  expect((await next(() => app.remove(of, folder))).length).toBe(3)
  expect(db.records.size).toBe(6)
  await next(() => app.remove(of, of.doc))
  expect([...db.records.keys()]).toEqual(['kept'])
})
const $plain = (v: unknown) => JSON.parse(JSON.stringify(v))

it('what the browser could not store is stored with the next change, also new and deleted requests', async () => {
  const app = await start()
  await app.load([file([request('a'), request('b')])])
  db.full = true
  app.save()
  await soon()
  const [of] = app.collections
  app.remove(of, of.doc.item[0])
  app.save()
  await soon()
  expect(db.records.size).toBe(0)
  db.full = false
  app.edited(of, of.doc.item[0])
  app.save()
  await soon()
  expect(app.unsaved).toBe(false)
  expect((await start()).collections[0].doc.item).toEqual([expect.objectContaining({ name: 'b' })])
  expect([...db.records.keys()].filter((k) => k.startsWith('request:')).length).toBe(1)
})

it('a token that comes after its request was deleted leaves nothing behind', async () => {
  const app = await start()
  await app.load([file([request('a')])])
  app.save()
  const [of] = app.collections
  const [node] = of.doc.item
  app.remove(of, node)
  app.save()
  app.edited(of, node)
  app.save()
  await soon()
  expect([...db.records.keys()].filter((k) => k.startsWith('request:'))).toEqual([])
})

it('a collection that is stored in one piece opens, and is then stored in parts without the bodies of examples', async () => {
  const item = [request('a', { response: [example('hidden1')] }), { name: 'F', item: [request('b')] }]
  db.records.set('kept', { collections: ['1'], environments: [], environment: '', keepSecrets: false })
  db.records.set('collection:1', { info: { name: 'Cases' }, item })
  const app = await start()
  expect(textOf($plain(app.collections[0].doc.item))).toBe(textOf(item))
  app.save()
  await soon()
  expect([...db.records.keys()].filter((k) => k.startsWith('request:')).length).toBe(2)
  expect(textOf(db.records)).not.toContain('hidden1')
  expect((await start()).collections[0].doc.item.map((n) => n.name)).toEqual(['a', 'F'])
})
