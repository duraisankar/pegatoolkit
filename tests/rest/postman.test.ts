import { expect, it } from 'vitest'
import { countRequests, pathTo, readExport, SCHEMA, scriptsOf, writeExport } from '#tools/rest/core/postman.ts'
import { zip } from '../shared/zip.ts'
import { random } from './helpers.ts'

const V21 = SCHEMA
const V20 = 'https://schema.getpostman.com/json/collection/v2.0.0/collection.json'
const read = (json: unknown, name = 'cases.postman_collection.json') => readExport(new Blob([typeof json === 'string' ? json : JSON.stringify(json)]), name)
const one = (request: unknown, schema = V21) => ({ info: { name: 'Cases', schema }, item: [{ name: 'Get', request }] })

it('gives back every collection as it was, also what the tool does not know', async () => {
  const { next, pick, times } = random(7)
  const word = () => pick(['case', 'a b', '{{host}}', 'é', '1', 'x-y', '"q"', 'id'])
  const extra = () => (next() < 0.3 ? { [`x_${pick(['a', 'b'])}`]: pick([1, null, [1, { a: 'b' }], 'text', { deep: [true] }]) } : {})
  const query = () => times(3, () => ({ key: pick(['a', 'b', 'c']), value: pick(['1', '{{x}}', '']), ...(next() < 0.3 && { disabled: true }), ...extra() }))
  const url = () => {
    const q = query()
    const on = q.filter((p) => !p.disabled)
    return { raw: `{{host}}/cases/:id${on.length ? `?${on.map((p) => `${p.key}=${p.value}`).join('&')}` : ''}`, host: ['{{host}}'], path: ['cases', ':id'], ...(q.length && { query: q }), variable: [{ key: 'id', value: word() }], ...extra() }
  }
  const event = () => ({ listen: pick(['test', 'prerequest']), script: { type: 'text/javascript', exec: times(2, word) } })
  const request = () => ({ method: pick(['GET', 'POST', 'PATCH']), header: times(2, () => ({ key: word(), value: word(), ...extra() })), url: url(), body: pick<unknown>([undefined, { mode: 'raw', raw: word() }, { mode: 'graphql', graphql: { query: '{a}' } }]), auth: pick<unknown>([undefined, null, { type: 'hawk', hawk: [{ key: 'authId', value: 'a' }] }]), ...extra() })
  const item = (depth: number): unknown => (depth < 3 && next() < 0.4 ? { name: word(), item: times(3, () => item(depth + 1)), ...extra() } : { name: word(), event: times(2, event), request: request(), response: times(1, () => ({ name: word(), originalRequest: request(), body: word() })), ...extra() })
  for (let i = 0; i < 300; i++) {
    const text = JSON.stringify({ info: { _postman_id: `${i}`, name: 'Cases', schema: V21 }, item: times(4, () => item(0)), variable: [{ key: 'x', value: word() }], ...extra() })
    const { collections, notes } = await read(text)
    expect(JSON.parse(writeExport(collections[0]))).toEqual(JSON.parse(text))
    expect(notes).toEqual([])
  }
})

it('reads the short forms and version 2.0 into the same as version 2.1', async () => {
  const short = (await read(one('https://example.com/a?b=1'))).collections[0].item[0].request
  expect(short).toMatchObject({ method: 'GET', url: { raw: 'https://example.com/a?b=1', query: [{ key: 'b', value: '1' }] } })
  const old = (await read(one({ method: 'POST', header: 'Accept: a/b\nX-A: 1:2', url: 'https://example.com', auth: { type: 'basic', basic: { username: 'Ann', password: 'x' } } }, V20))).collections[0]
  expect(old.info.schema).toBe(V21)
  expect(old.item[0].request!.header).toEqual([{ key: 'Accept', value: 'a/b' }, { key: 'X-A', value: '1:2' }]) // prettier-ignore
  expect(old.item[0].request!.auth!.basic).toMatchObject([{ key: 'username', value: 'Ann' }, { key: 'password', value: 'x' }]) // prettier-ignore
})

it('makes the text of a URL that has only parts', async () => {
  const url = { protocol: 'https', host: ['example', 'com'], port: '8443', path: ['a', ':id'], query: [{ key: 'b', value: '1' }, { key: 'c', value: '2', disabled: true }, { key: 'd', value: null }] } // prettier-ignore
  const { collections } = await read(one({ url }))
  expect(collections[0].item[0].request!.url!.raw).toBe('https://example.com:8443/a/:id?b=1&d')
})

it('says when a URL and its list differ, and keeps what only the list has, turned off', async () => {
  const { collections, notes } = await read(one({ url: { raw: 'https://example.com/a?b=1', query: [{ key: 'b', value: '1' }, { key: 'c', value: '2' }] } })) // prettier-ignore
  expect(notes).toEqual([expect.stringContaining('differ in 1 request.')])
  expect(collections[0].item[0].request!.url!.query).toEqual([{ key: 'b', value: '1' }, { key: 'c', value: '2', disabled: true }]) // prettier-ignore
})

it('keeps a long number in a variable as it is written', async () => {
  const text = '{"name":"Dev","values":[{"key":"a","value":12345678901234567890},{"key":"b","value":1.50},{"key":"c","value":42}]}'
  const { environments } = await read(text)
  expect(environments[0].values.map((v) => v.value)).toEqual(['12345678901234567890', '1.50', 42])
})

it("reads a zip, and Postman's export of everything", async () => {
  const files = { 'archive.json': '{}', 'collection/1.json': JSON.stringify(one('https://a.example.com')), 'environment/2.json': JSON.stringify({ name: 'Dev', values: [] }), 'notes.txt': 'x', '__MACOSX/a.json': 'x' }
  for (const store of [false, true]) {
    const found = await readExport(zip(files, { store }), 'all.zip')
    expect(found.collections.map((c) => c.info.name)).toEqual(['Cases'])
    expect(found.environments.map((e) => e.name)).toEqual(['Dev'])
    expect(found.notes).toEqual([expect.stringContaining('notes.txt')])
  }
  const dump = await read({ version: 1, collections: [one('https://a.example.com')], environments: [{ name: 'Dev', values: [] }], globals: [{ key: 'a', value: 'b' }] })
  expect(dump.environments.map((e) => [e.name, e._postman_variable_scope])).toEqual([['Dev', undefined], ['Globals', 'globals']]) // prettier-ignore
})

it('refuses what it can not read, and says why', async () => {
  await expect(read('{"a":')).rejects.toThrow('not valid JSON')
  await expect(read({ openapi: '3.0.0' })).rejects.toThrow('is not a Postman collection or environment')
  await expect(read({ name: 'Old', requests: [], order: [] })).rejects.toThrow('old v1 format')
  await expect(readExport(zip({ 'a.txt': 'x' }), 'a.zip')).rejects.toThrow('has no Postman collection')
  await expect(readExport(new Blob([new Uint8Array([123, 34, 255, 34, 125])]), 'a.json')).rejects.toThrow('not valid JSON')
})

it('finds the scripts around a request, and the way to it', async () => {
  const script = (text: string, more = {}) => ({ listen: 'test', script: { exec: [text] }, ...more })
  const { collections } = await read({ info: { name: 'Cases', schema: V21 }, event: [script('a')], item: [{ name: 'F', item: [{ name: 'R', request: 'https://example.com', event: [script('b'), script(' '), script('c', { disabled: true })] }] }] })
  const request = collections[0].item[0].item![0]
  const chain = pathTo(collections[0], request)!
  expect(chain.map((n) => n.name ?? 'Cases')).toEqual(['Cases', 'F', 'R'])
  expect(scriptsOf(chain).map((s) => [s.where, s.code])).toEqual([['Cases', 'a'], ['R', 'b']]) // prettier-ignore
  expect(countRequests(collections[0])).toBe(1)
  expect(pathTo(collections[0], {})).toBe(null)
})
