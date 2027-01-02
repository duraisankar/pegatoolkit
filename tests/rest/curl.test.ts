import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { readCurl, writeCurl } from '#tools/rest/core/curl.ts'
import type { Request } from '#tools/rest/core/postman.ts'
import { setRaw } from '#tools/rest/core/url.ts'
import { fieldsOf, listen, prepared, random, type Received, sendIt } from './helpers.ts'

let site: Awaited<ReturnType<typeof listen>>
let folder: string
beforeAll(async () => {
  site = await listen()
  folder = mkdtempSync(join(tmpdir(), 'rest-curl-'))
})
afterAll(() => {
  site.server.close()
  rmSync(folder, { recursive: true })
})
const run = async (command: string) => {
  await promisify(execFile)('bash', ['-c', `${command} --silent --max-time 5`], { cwd: folder })
  return site.last()
}
/** What the request says, without what each program adds. */
const own = ({ method, path, headers, body }: Received) => {
  const { host, connection, accept, 'user-agent': _, 'accept-language': _l, 'sec-fetch-mode': _s, 'accept-encoding': _e, 'content-length': _c, ...rest } = headers
  return { method, path, headers: rest, body: body.toString() }
}

it('a written command sends what the page sends, for many requests', async () => {
  const { next, pick, times } = random(5)
  const text = () => times(6, () => pick(['a', "'", '"', '\\', '$HOME', '`x`', '!', ' ', '\n', '%', '{', '}', '[', ']', '@', ';', '=', '&', 'é', '*', '~'])).join('')
  const line = () => text().replace(/[\né]/g, '').trim()
  for (let i = 0; i < 60; i++) {
    const method = pick(['GET', 'POST', 'PUT', 'DELETE'])
    const body = method === 'GET' ? undefined : pick([undefined, { mode: 'raw', raw: text(), options: { raw: { language: 'json' } } }, { mode: 'urlencoded', urlencoded: [{ key: text() || 'a', value: text() }] }]) // prettier-ignore
    const request: Request = { method, url: setRaw({}, `${site.url}/a/[1]?q=${line().replace(/[&=#]/g, '')}`), header: [{ key: 'X-A', value: line() }], body }
    if (next() < 0.4) request.auth = { type: 'basic', basic: [{ key: 'username', value: line() }, { key: 'password', value: text() }] } // prettier-ignore
    const { ready } = prepared(request)
    await sendIt(ready!)
    const page = own(site.last())
    expect(own(await run(writeCurl(ready!))), writeCurl(ready!)).toEqual(page)
  }
}, 30_000)

it('a written command has the headers that a browser keeps back', async () => {
  const { ready } = prepared({ url: setRaw({}, site.url), header: [{ key: 'Cookie', value: 'a=b' }, { key: 'Content-Length', value: '99' }] }) // prettier-ignore
  const got = await run(writeCurl(ready!))
  expect(got.headers.cookie).toBe('a=b')
  expect(got.headers).not.toHaveProperty('content-length')
})

it('a written command sends forms and files', async () => {
  writeFileSync(join(folder, 'my "scan".bin'), 'x\ny')
  const file = new File(['x\ny'], 'my "scan".bin')
  const files = () => [file]
  const form = prepared({ method: 'POST', url: setRaw({}, site.url), body: { mode: 'formdata', formdata: [{ key: 'a', value: '@b;c', type: 'text' }, { key: 'f', type: 'file' }] } }, { files }) // prettier-ignore
  const got = await fieldsOf(await run(writeCurl(form.ready!)))
  expect(got.get('a')).toBe('@b;c')
  expect(await (got.get('f') as File).text()).toBe('x\ny')
  const whole = await run(writeCurl(prepared({ method: 'POST', url: setRaw({}, site.url), body: { mode: 'file' } }, { files }).ready!))
  expect(whole.body.toString()).toBe('x\ny')
  expect(whole.headers).not.toHaveProperty('content-type')
})

it.each([
  `curl URL/a`,
  `curl -X PATCH 'URL/a?b=1&c=%20' -H 'X-A: it'\\''s' -H "X-B: a \\"b\\" \\$c"`,
  `curl URL \\\n  -H 'Accept: a/b' \\\n  --data-raw '{"a": "b\n c"}' -H 'Content-Type: application/json'`,
  `curl URL -d a=1 -d 'b=2 3'`,
  `curl URL -d 'a=1&b=2'`,
  `curl -sSL -XPUT URL -uAnn:p:w --compressed`,
  `curl URL --data-raw $'it\\'s \\x41\\n\\xc3\\xa9 \\\\'`,
  `curl URL --json '{"a":1}'`,
  `curl -G URL/x --data-urlencode 'q=a b&c' -d d=1`,
  `curl URL -I`,
  `curl URL --data-urlencode 'a b' -H 'Content-Type: text/plain'`,
  `curl URL/a/:b/c`,
  `curl URL -H 'X-Empty;' -H 'Cookie: a=b'`,
])('reads a command into a request that sends the same: %s', async (template) => {
  const command = template.replaceAll('URL', site.url)
  const wanted = own(await run(command))
  const { node } = readCurl(command)
  const { ready, problems } = prepared(node.request!)
  expect(problems).toEqual([])
  await sendIt(ready!)
  const got = own(site.last())
  for (const [name, value] of ready!.dropped) got.headers[name.toLowerCase()] = value
  expect(got).toEqual(wanted)
})

// Not in the list above, as the bash of a Mac is too old for it.
it('reads characters that are written as their code, as browsers copy them', () => {
  expect(readCurl(`curl https://a.example.com -H 'Content-Type: text/plain' --data-raw $'\\u00e9\\u0021 \\ud83d\\ude00'`).node.request!.body!.raw).toBe('é! 😀')
})

it('reads a form with a file, whose content has to be chosen again', () => {
  const { node } = readCurl(`curl https://a.example.com -F 'a=1' -F 'f=@/tmp/x.pdf;type=application/pdf'`)
  expect(node.request).toMatchObject({ method: 'POST', body: { mode: 'formdata', formdata: [{ key: 'a', value: '1' }, { key: 'f', type: 'file', src: '/tmp/x.pdf', contentType: 'application/pdf' }] } }) // prettier-ignore
  expect(readCurl(`curl https://a.example.com --data-binary @x.bin`).node.request!.body).toEqual({ mode: 'file', file: { src: 'x.bin' } })
})

it('says what it leaves out, and refuses what would change the request', () => {
  expect(readCurl('curl -k https://a.example.com | jq .').notes).toEqual(expect.arrayContaining([expect.stringContaining('What follows'), 'Not used here: -k.']))
  expect(readCurl('curl https://a.example.com -H "Authorization: Bearer $TOKEN"').notes).toEqual([expect.stringContaining('$TOKEN is a variable of a shell')])
  for (const [command, why] of [
    ['wget https://a.example.com', 'Start the command with curl'],
    ['curl', 'no URL'],
    ["curl 'https://a.example.com", 'cut off'],
    ['curl https://a.example.com --digest', '--digest is not known'],
    ['curl https://a.example.com https://b.example.com', 'more than one URL'],
    ['curl https://a.example.com -d @body.json', 'reads a file'],
    ['curl "https://a.example.com" ^\n -H ^"a: b^"', 'Windows'],
  ]) expect(() => readCurl(command), command).toThrow(why) // prettier-ignore
})
