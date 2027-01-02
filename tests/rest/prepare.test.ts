import { afterAll, beforeAll, expect, it } from 'vitest'
import { prepareToken, readToken } from '#tools/rest/core/prepare.ts'
import { setRaw } from '#tools/rest/core/url.ts'
import { fieldsOf, listen, prepared, random, sendIt } from './helpers.ts'

let site: Awaited<ReturnType<typeof listen>>
beforeAll(async () => void (site = await listen()))
afterAll(() => void site.server.close())
const url = (rest: string) => setRaw({}, `${site.url}${rest}`)
const bodyOf = (text: string) => ({ mode: 'raw', raw: text })

it('a server gets each parameter as it was written, for many', async () => {
  const { pick, times } = random(11)
  const text = () => times(4, () => pick(['a', ' ', 'é', '+', '%', '"', '<', '|', '{{v}}', '/', '?', ':', "'", '😀'])).join('')
  for (let i = 0; i < 150; i++) {
    const rows = [...times(4, () => [pick(['a', 'b', 'c d']), text()]), ['z', '1']]
    const { ready } = prepared({ url: url(`/x?${rows.map(([k, v]) => `${k}=${v}`).join('&')}`) }, { values: { v: 'V 1' } })
    await sendIt(ready!)
    const got = new URL(site.last().path, site.url).search.slice(1)
    // Written here by hand, since + and % stay as they are in a URL.
    const plain = (s: string) => decodeURIComponent(s.replace(/%(?![\da-f]{2})/gi, '%25'))
    expect(got.split('&').map((p) => plain(p))).toEqual(rows.map(([k, v]) => plain(`${k}=${v}`.replaceAll('{{v}}', 'V 1'))))
  }
})

it('fills path parameters, each as one part of the path', async () => {
  const request = { url: { ...url('/cases/:id/:part'), variable: [{ key: 'id', value: 'ORG-WORK C-1/2' }, { key: 'part', value: '{{p}}' }] } } // prettier-ignore
  await sendIt(prepared(request, { values: { p: 'a?b#c' } }).ready!)
  expect(site.last().path).toBe('/cases/ORG-WORK%20C-1%2F2/a%3Fb%23c')
  expect(prepared({ url: url('/cases/:id') }).problems).toEqual(['Give the path parameter id a value.'])
})

it('sends headers that are on, and says which a browser keeps back', async () => {
  const header = [{ key: 'X-A', value: '{{v}}' }, { key: 'X-Off', value: '1', disabled: true }, { key: 'Cookie', value: 'a=b' }, { key: 'X-A', value: '2' }, { key: 'X-Empty', value: '' }] // prettier-ignore
  const out = prepared({ url: url('/'), header }, { values: { v: '1' } })
  await sendIt(out.ready!)
  expect(site.last().headers).toMatchObject({ 'x-a': '1, 2', 'x-empty': '' })
  expect(site.last().headers).not.toHaveProperty('x-off')
  expect(out.ready!.dropped).toEqual([['Cookie', 'a=b']])
  expect(out.notes).toEqual(['A browser does not let a page send this header: Cookie.'])
  for (const bad of [{ key: 'a b', value: '1' }, { key: 'a', value: 'x\ny' }, { key: 'a', value: '“x”' }]) expect(prepared({ url: url('/'), header: [bad] }).ready, JSON.stringify(bad)).toBe(null)
})

it('sends each kind of body as it is', async () => {
  const text = '{"a": "{{v}}", "n": 12345678901234567890, "é": "😀"}\r\n'
  await sendIt(prepared({ method: 'POST', url: url('/'), body: { ...bodyOf(text), options: { raw: { language: 'json' } } } }, { values: { v: 'x' } }).ready!)
  expect(site.last().body.toString()).toBe(text.replace('{{v}}', 'x'))
  expect(site.last().headers['content-type']).toBe('application/json')

  await sendIt(prepared({ method: 'PUT', url: url('/'), header: [{ key: 'content-type', value: 'application/vnd.x' }], body: bodyOf('x') }).ready!)
  expect(site.last()).toMatchObject({ method: 'PUT', headers: { 'content-type': 'application/vnd.x' } })

  const fields: [string, string][] = [['a b', '1&2=3'], ['a b', '%20+é'], ['c', '']] // prettier-ignore
  await sendIt(prepared({ method: 'POST', url: url('/'), body: { mode: 'urlencoded', urlencoded: [...fields.map(([key, value]) => ({ key, value })), { key: 'off', value: '1', disabled: true }] } }).ready!)
  expect([...new URLSearchParams(site.last().body.toString())]).toEqual(fields)
  expect(site.last().headers['content-type']).toBe('application/x-www-form-urlencoded')

  const file = new File([new Uint8Array([0, 255, 13, 10])], 'scan 1.bin', { type: 'image/x-a' })
  const body = { mode: 'formdata', formdata: [{ key: 'note', value: 'a\nb', type: 'text' }, { key: 'scan', type: 'file', src: '/old/scan.bin' }] } // prettier-ignore
  const out = prepared({ method: 'POST', url: url('/'), body, header: [{ key: 'Content-Type', value: 'multipart/form-data' }] }, { files: () => [file] })
  await sendIt(out.ready!)
  const got = await fieldsOf(site.last())
  expect((got.get('note') as string).replace('\r\n', '\n')).toBe('a\nb')
  expect(got.get('scan')).toMatchObject({ name: 'scan 1.bin', type: 'image/x-a' })
  expect([...new Uint8Array(await (got.get('scan') as File).arrayBuffer())]).toEqual([0, 255, 13, 10])
  expect(out.notes).toHaveLength(1)
  expect(prepared({ method: 'POST', url: url('/'), body }).problems[0]).toContain('Choose the file for the form field scan')

  await sendIt(prepared({ method: 'POST', url: url('/'), body: { mode: 'file', file: { src: 'a' } } }, { files: () => [file] }).ready!)
  expect([...site.last().body]).toEqual([0, 255, 13, 10])
  expect(site.last().headers['content-type']).toBe('image/x-a')
})

it('leaves the body of a GET out as Postman does, and says so', () => {
  const request = { url: url('/'), body: bodyOf('x') }
  expect(prepared(request)).toMatchObject({ ready: { content: null }, notes: ['The body is not sent, as the method is GET.'] })
  expect(prepared(request, { root: { protocolProfileBehavior: { disableBodyPruning: true } } }).problems[0]).toContain("can't send a body with GET")
})

it('takes the auth of the nearest that has one', async () => {
  const basic = (username: string, password: string) => ({ type: 'basic', basic: [{ key: 'username', value: username }, { key: 'password', value: password }] }) // prettier-ignore
  const bearer = { type: 'bearer', bearer: [{ key: 'token', value: '{{t}}' }] }
  const sent = async (out: ReturnType<typeof prepared>) => (await sendIt(out.ready!), site.last().headers.authorization)
  const around = { values: { t: 'abc' }, folder: { auth: bearer }, root: { auth: basic('Ann', 'x') } }
  expect(await sent(prepared({ url: url('/') }, around))).toBe('Bearer abc')
  expect(await sent(prepared({ url: url('/'), auth: basic('Zoë', 'p:ä') }, around))).toBe(`Basic ${Buffer.from('Zoë:p:ä').toString('base64')}`)
  expect(await sent(prepared({ url: url('/'), auth: { type: 'noauth' } }, around))).toBe(undefined)
  expect(await sent(prepared({ url: url('/'), auth: null }, { root: { auth: basic('Ann', '') } }))).toBe(`Basic ${Buffer.from('Ann:').toString('base64')}`)
  const twice = prepared({ url: url('/'), header: [{ key: 'authorization', value: 'mine' }] }, around)
  expect(await sent(twice)).toBe('Bearer abc')
  expect(twice.notes).toEqual(['The header Authorization is replaced by the one from Auth.'])
})

it('says where the auth is that lacks something', () => {
  const auth = { type: 'bearer', bearer: [] }
  expect(prepared({ url: url('/'), auth }).problems).toEqual(['Enter the token in Auth.'])
  expect(prepared({ url: url('/') }, { folder: { auth } }).problems).toEqual(['Enter the token in Auth of Folder.'])
  expect(prepared({ url: url('/') }, { root: { auth } }).problems).toEqual(['Enter the token in Auth of Cases.'])
})

it('sends an API key and a token where they say', async () => {
  const key = (where: string) => ({ type: 'apikey', apikey: [{ key: 'key', value: 'X Key' }, { key: 'value', value: 'a&b' }, { key: 'in', value: where }] }) // prettier-ignore
  await sendIt(prepared({ url: url('/?a=1'), auth: key('query') }).ready!)
  expect(site.last().path).toBe('/?a=1&X%20Key=a%26b')
  expect(prepared({ url: url('/'), auth: key('header') }).problems[0]).toContain('not allowed')
  const oauth = (more: object[]) => ({ type: 'oauth2', oauth2: [{ key: 'accessToken', value: 'abc' }, ...more] })
  await sendIt(prepared({ url: url('/'), auth: oauth([]) }).ready!)
  expect(site.last().headers.authorization).toBe('Bearer abc')
  await sendIt(prepared({ url: url('/'), auth: oauth([{ key: 'addTokenTo', value: 'queryParams' }]) }).ready!)
  expect(site.last().path).toBe('/?access_token=abc')
})

it.each([
  ['no URL', {}, 'Enter a URL.'],
  ['a URL without https', { url: setRaw({}, 'example.com') }, 'Start the URL with'],
  ['a password in the URL', { url: setRaw({}, 'https://a:b@example.com') }, 'Use Basic auth'],
  ['a variable without a value', { url: setRaw({}, '{{host}}/a') }, 'No value for host.'],
  ['one only in the body', { method: 'POST', url: setRaw({}, 'https://a.example.com'), body: bodyOf('{{x}}') }, 'No value for x.'],
  ['a method that browsers refuse', { method: 'TRACE', url: setRaw({}, 'https://a.example.com') }, "can't send TRACE"],
  ['auth it does not know', { url: setRaw({}, 'https://a.example.com'), auth: { type: 'digest' } }, "type digest can't be used here"],
  ['an empty token', { url: setRaw({}, 'https://a.example.com'), auth: { type: 'bearer', bearer: [] } }, 'Enter the token'],
  ['a body it does not know', { method: 'POST', url: setRaw({}, 'https://a.example.com'), body: { mode: 'graphql' } }, "type graphql can't be sent"],
  ['a secret that was not kept', { url: setRaw({}, 'https://a.example.com'), header: [{ key: 'X-Token', value: '', secretRemoved: true }] }, 'Enter the header X-Token again'],
  ['a password that was not kept', { url: setRaw({}, 'https://a.example.com'), auth: { type: 'basic', basic: [{ key: 'password', value: '', secretRemoved: true }] } }, 'Enter the password in Auth again'],
])('does not send with %s', (_, request, why) => {
  const out = prepared(request)
  expect(out.ready).toBe(null)
  expect(out.problems.join(' ')).toContain(why)
})

it('sends what a whole address in a variable says', async () => {
  await sendIt(prepared({ url: setRaw({}, '{{all}}&b=2') }, { values: { all: `${site.url}/a?x=1` } }).ready!)
  expect(site.last().path).toBe('/a?x=1&b=2')
  await sendIt(prepared({ url: setRaw({}, '{{all}}?b={{v}}') }, { values: { all: `${site.url}/a?x=1`, v: '#1' } }).ready!)
  expect(site.last().path).toBe('/a?x=1&b=%231')
})

it('asks for a token, and reads the answer', async () => {
  const auth = (where: string) => ({ type: 'oauth2', oauth2: [{ key: 'accessTokenUrl', value: '{{site}}/token' }, { key: 'clientId', value: 'id' }, { key: 'clientSecret', value: 's&t' }, { key: 'scope', value: 'a b' }, { key: 'client_authentication', value: where }] }) // prettier-ignore
  const lookup = (key: string) => (key === 'site' ? { key, value: site.url } : undefined)
  await sendIt(prepareToken(auth('header'), lookup).ready!)
  expect(site.last()).toMatchObject({ method: 'POST', path: '/token', headers: { authorization: `Basic ${Buffer.from('id:s&t').toString('base64')}` } })
  expect(Object.fromEntries(new URLSearchParams(site.last().body.toString()))).toEqual({ grant_type: 'client_credentials', scope: 'a b' })
  await sendIt(prepareToken(auth('body'), lookup).ready!)
  expect(site.last().headers).not.toHaveProperty('authorization')
  expect(Object.fromEntries(new URLSearchParams(site.last().body.toString()))).toEqual({ grant_type: 'client_credentials', scope: 'a b', client_id: 'id', client_secret: 's&t' })
  expect(prepareToken(auth('body'), () => undefined).problems).toEqual(['No value for site.'])
  expect(readToken('{"access_token":"abc","expires_in":3600}')).toEqual({ token: 'abc', seconds: 3600 })
  for (const text of ['', '{}', '[]', 'null', '{"access_token":1}']) expect(readToken(text), text).toBe(null)
})

it('says what Postman would do that this does not', () => {
  const event = [{ listen: 'test', script: { exec: ['x'] } }]
  const out = prepared({ url: url('/') }, { root: { event }, folder: { protocolProfileBehavior: { followRedirects: false } } })
  expect(out.notes).toEqual([expect.stringContaining('Redirects are followed'), expect.stringContaining('A script is not run.')])
  expect(out.ready).not.toBe(null)
})

it('gives a note once, also when two form fields with one name have it', () => {
  const formdata = [1, 2].map((n) => ({ key: 'part', value: String(n), type: 'text', contentType: 'text/plain' }))
  const { notes } = prepared({ method: 'POST', url: { raw: 'https://a.example.com/' }, body: { mode: 'formdata', formdata } })
  expect(notes).toEqual(['A browser does not send the content type of the form field part.'])
})
