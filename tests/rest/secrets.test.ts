import { expect, it } from 'vitest'
import { countRemoved, isSecretName, withoutMarks, withoutSecrets } from '#tools/rest/core/secrets.ts'
import { setRaw } from '#tools/rest/core/url.ts'
import { collection } from './helpers.ts'

let n = 0
/** A made-up secret, which must be nowhere afterwards. */
const hide = () => `hidden${++n}`
const request = () => ({
  method: 'POST',
  url: { ...setRaw({}, `https://Ann:${hide()}@a.example.com/x/:token?api_key=${hide()}&a=1#access_token=${hide()}`), variable: [{ key: 'token', value: hide() }] },
  header: [{ key: 'Authorization', value: `Bearer ${hide()}` }, { key: 'X-Api-Key', value: hide(), disabled: true }, { key: 'Cookie', value: `a=${hide()}` }, { key: 'Accept', value: 'a/b' }], // prettier-ignore
  auth: { type: 'basic', basic: [{ key: 'username', value: 'Ann' }, { key: 'password', value: hide() }], oauth2: [{ key: 'clientSecret', value: hide() }, { key: 'accessToken', value: hide() }, { key: 'tokenRequestParams', value: [{ key: 'x', value: hide() }] }], other: { a: hide() } }, // prettier-ignore
  body: { mode: 'urlencoded', urlencoded: [{ key: 'client_secret', value: hide() }, { key: 'b', value: '2' }], formdata: [{ key: 'userPassword', value: hide(), type: 'text' }] }, // prettier-ignore
  certificate: { passphrase: hide() },
})

it('leaves no secret in any place that it knows', () => {
  const all = collection([{ name: 'F', auth: request().auth, item: [{ name: 'R', request: request(), response: [{ name: 'E', originalRequest: request(), header: [{ key: 'Set-Cookie', value: hide() }], cookie: [{ name: 'sid', value: hide() }] }] }] }], { // prettier-ignore
    auth: { type: 'unknown', unknown: [{ key: 'anything', value: hide() }] },
    variable: [{ key: 'db_password', value: hide() }, { key: 'x', value: hide(), type: 'secret' }, { key: 'host', value: 'a.example.com' }], // prettier-ignore
  })
  const before = JSON.stringify(all)
  expect(before.match(/hidden/g)!.length).toBeGreaterThan(40)
  const safe = withoutSecrets(all)
  expect(JSON.stringify(safe).match(/hidden\d*/g)).toBe(null)
  expect(JSON.stringify(all)).toBe(before)
  for (const kept of ['a.example.com', 'Ann', 'a/b', '"2"']) expect(JSON.stringify(safe)).toContain(kept)
  expect(countRemoved(safe)).toBeGreaterThan(30)
  expect(JSON.stringify(withoutMarks(safe))).not.toContain('secretRemoved')
  expect(withoutSecrets(safe)).toEqual(safe)
})

it('keeps the names of variables, as they give nothing away', () => {
  const header = [{ key: 'Authorization', value: 'Bearer {{token}}' }, { key: 'X-Token', value: '{{a}}' }, { key: 'Cookie', value: '' }] // prettier-ignore
  expect(withoutSecrets({ header })).toEqual({ header })
  expect(withoutSecrets({ header: [{ key: 'X-Token', value: 'abc{{a}}' }] }).header[0].value).toBe('')
})

it('knows secrets by their names, and not what only speaks of one', () => {
  for (const name of ['password', 'userPwd', 'access_token', 'Api-Key', 'apiKey', 'clientSecret', 'X-Auth', 'sessionId', 'DB_PASS']) expect(isSecretName(name), name).toBe(true)
  for (const name of ['host', 'passenger', 'author', 'accessTokenUrl', 'tokenType', 'caseId', 'keyword', 'monkey', 'token_expires_in']) expect(isSecretName(name), name).toBe(false)
})
