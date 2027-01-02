import { constants, generateKeyPairSync, type KeyObject, sign } from 'node:crypto'
import { expect, it } from 'vitest'
import { sample } from '#tools/jwt/core/sample.ts'
import { find } from '#tools/jwt/core/find.ts'
import { read } from '#tools/jwt/core/token.ts'
import { needs, verify } from '#tools/jwt/core/verify.ts'
import { EC, RSA } from './certificates.ts'
import { b64, SECRET, tokenOf } from './helpers.ts'

const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 })
const ec = (namedCurve: string) => generateKeyPairSync('ec', { namedCurve })
const ed = generateKeyPairSync('ed25519')
const pem = (key: KeyObject) => key.export({ type: 'spki', format: 'pem' }) as string
const jwk = (key: KeyObject, more = {}) => ({ ...key.export({ format: 'jwk' }), ...more })

function signed(alg: string, key: KeyObject, more = {}) {
  const text = `${b64(JSON.stringify({ alg, ...more }))}.${b64('{"sub":"ann"}')}`
  const hash = /\d+$/.test(alg) && alg !== 'Ed25519' ? `sha${alg.slice(2)}` : null
  const pss = alg.startsWith('PS') ? { padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST } : {}
  return `${text}.${sign(hash, Buffer.from(text), { key, dsaEncoding: 'ieee-p1363', ...pss }).toString('base64url')}`
}
const check = (raw: string, key: string, form: 'text' | 'base64' | 'jwk' = 'text') => verify(read(raw), key, form)
/** The token with something else in its payload. */
const changed = (raw: string) => raw.split('.').with(1, b64('{"sub":"eve"}')).join('.') // prettier-ignore

const PAIRS = [
  ...['RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512'].map((alg) => [alg, rsa, generateKeyPairSync('rsa', { modulusLength: 2048 })] as const),
  ...[['ES256', 'P-256'], ['ES384', 'P-384'], ['ES512', 'P-521']].map(([alg, crv]) => [alg, ec(crv), ec(crv)] as const), // prettier-ignore
  ...['EdDSA', 'Ed25519'].map((alg) => [alg, ed, generateKeyPairSync('ed25519')] as const),
] as const

it.each(PAIRS)('%s: the signature fits its key as PEM, bare Base64, JWK and JWK set, and no other', async (alg, pair, other) => {
  const raw = signed(alg, pair.privateKey, { kid: 'one' })
  const right = [pem(pair.publicKey), pem(pair.publicKey).replace(/-----.*-----|\n/g, ''), JSON.stringify(jwk(pair.publicKey, { kid: 'one' })), JSON.stringify({ keys: [jwk(other.publicKey, { kid: 'two' }), jwk(pair.publicKey, { kid: 'one', alg, use: 'sig', x5t: 'x' })] })]
  for (const key of right) {
    expect(await check(raw, key), key).toEqual({ is: 'right', notes: [] })
    expect((await check(changed(raw), key)).is).toBe('wrong')
  }
  for (const key of [pem(other.publicKey), JSON.stringify(jwk(other.publicKey))]) expect((await check(raw, key)).is).toBe('wrong')
})
it.each([['RS256', RSA], ['ES256', EC]] as const)('%s: takes the key from a certificate, and says that it checks no more of it', async (_, { token, certificate }) => { // prettier-ignore
  for (const key of [certificate, certificate.replace(/-----.*-----|\n/g, '')]) {
    expect(await check(token, key)).toMatchObject({ is: 'right', notes: [expect.stringMatching(/dates and who issued it are not checked/)] })
    expect((await check(changed(token), key)).is).toBe('wrong')
  }
  expect(await check(token, `${certificate}\n${certificate}`)).toMatchObject({ is: 'right', notes: [expect.anything(), expect.stringMatching(/Only the first/)] })
})
it('checks the example of RFC 7515, whose JSON has line breaks', async () => {
  const raw = 'eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
  const k = 'AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow'
  expect(await check(raw, k, 'base64')).toEqual({ is: 'right', notes: [] })
  expect(await check(raw, JSON.stringify({ kty: 'oct', k }), 'jwk')).toEqual({ is: 'right', notes: [] })
  expect((await check(raw, k, 'text')).is).toBe('wrong')
})
it('takes a secret exactly as it is given', async () => {
  const raw = tokenOf('{}')
  expect(await check(raw, SECRET)).toEqual({ is: 'right', notes: [] })
  expect(await check(raw, `${SECRET}\n`)).toMatchObject({ is: 'wrong', notes: [expect.stringMatching(/line break/)] })
  expect((await check(raw, Buffer.from(SECRET).toString('base64'), 'base64')).is).toBe('right')
  expect(await check(raw, 'not base64!', 'base64')).toMatchObject({ is: 'unknown', why: expect.stringMatching(/choose Text/) })
  expect(await check(tokenOf('{}', undefined, 'pässword'), 'pässword')).toMatchObject({ is: 'right', notes: [expect.stringMatching(/has 9 bytes/)] })
})
it('does not hide that the key has another kid than the token', async () => {
  const raw = signed('RS256', rsa.privateKey, { kid: 'one' })
  expect(await check(raw, JSON.stringify({ keys: [jwk(rsa.publicKey, { kid: 'two' })] }))).toMatchObject({ is: 'right', notes: [expect.stringMatching(/no key here has that kid/)] })
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey
  // The one with the right kid counts, even if another would fit.
  expect((await check(raw, JSON.stringify({ keys: [jwk(other, { kid: 'one' }), jwk(rsa.publicKey, { kid: 'two' })] }))).is).toBe('wrong')
})
it('warns when a JWK has the private key too', async () => {
  const raw = signed('RS256', rsa.privateKey)
  expect(await check(raw, JSON.stringify(jwk(rsa.privateKey)))).toMatchObject({ is: 'right', notes: [expect.stringMatching(/private key too/)] })
})
it('says why a key can not be used, and never that the signature is wrong then', async () => {
  const raw = signed('RS256', rsa.privateKey)
  const why = async (key: string, token = raw) => {
    const result = await check(token, key)
    expect(result.is).toBe('unknown')
    return (result as { why: string }).why
  }
  const ecPem = pem(ec('P-256').publicKey)
  expect(await why(ecPem)).toMatch(/not an RSA key/)
  expect(await why(pem(rsa.publicKey), signed('ES256', ec('P-256').privateKey))).toMatch(/not a P-256 key/)
  expect(await why(JSON.stringify(jwk(ed.publicKey)))).toMatch(/no RSA key here/)
  expect(await why(JSON.stringify(jwk(rsa.publicKey, { alg: 'RS512' })))).toMatch(/not meant for RS256/)
  expect(await why(JSON.stringify(jwk(rsa.publicKey, { use: 'enc' })))).toMatch(/not meant for RS256/)
  expect(await why('{"kty":"RSA"}')).toMatch(/could not be read/)
  expect(await why('{"kty":')).toMatch(/not valid JSON/)
  expect(await why('hello')).toMatch(/could not be read as a public key/)
  expect(await why(rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string)).toMatch(/private key/)
  expect(await why(rsa.publicKey.export({ type: 'pkcs1', format: 'pem' }) as string)).toMatch(/older form/)
  for (let cut = 1; cut < 40; cut++) expect(await why(RSA.certificate.replace(/-----.*-----|\n/g, '').slice(0, cut * 20))).toMatch(/could not be read/)
})
it('says when a signature has the wrong size, such as the DER form of ES256', async () => {
  const pair = ec('P-256')
  const [h, p] = signed('ES256', pair.privateKey).split('.')
  const der = sign('sha256', Buffer.from(`${h}.${p}`), { key: pair.privateKey }).toString('base64url')
  expect(await check(`${h}.${p}.${der}`, pem(pair.publicKey))).toMatchObject({ is: 'wrong', notes: [expect.stringMatching(/always has 64/)] })
})
it('asks for a key only where a signature can be checked', () => {
  const of = (header: string, end = 'abcd') => needs(read(`${b64(header)}.${b64('{}')}.${end}`))
  expect(of('{"alg":"HS256"}')).toEqual({ is: 'secret' })
  expect(of('{"alg":"PS256"}')).toEqual({ is: 'key' })
  for (const header of ['{"alg":"none"}', '{"alg":"None"}', '{}', '{"alg":"ES256K"}', '{"alg":"RS256","b64":false}', '{"alg":"constructor"}']) expect(of(header).is, header).toBe('nothing')
  expect(of('{"alg":"RS256"}', '').is).toBe('nothing')
})
it('makes a sample that is valid now, with the secret that fits', async () => {
  const { token, secret } = await sample(1_800_000_000_000)
  expect(find(token).tokens.map((t) => t.raw)).toEqual([token])
  expect(JSON.parse(read(token).payload!.text)).toMatchObject({ iat: 1_800_000_000, exp: 1_800_003_600 })
  expect(await check(token, secret)).toEqual({ is: 'right', notes: [] })
})
