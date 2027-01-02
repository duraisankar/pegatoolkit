/** A token to try the page with. Made when it is asked for, so that it is not expired. Everything in it is made up. */
import { encode } from './base64.ts'

const SECRET = 'a-sample-secret-that-is-not-used-anywhere'

export async function sample(now: number): Promise<{ token: string; secret: string }> {
  const seconds = Math.floor(now / 1000)
  const header = { alg: 'HS256', typ: 'JWT', kid: 'sample-key' }
  const claims = {
    iss: 'https://login.example.com',
    sub: 'ann@example.com',
    aud: 'https://pega.example.com/prweb/api',
    client_id: 'sample-client',
    scope: 'openid cases.read',
    roles: ['CaseWorker', 'Manager'],
    iat: seconds,
    nbf: seconds,
    exp: seconds + 3600,
    jti: '5f1c7a52-sample',
  }
  const text = new TextEncoder()
  const signed = [header, claims].map((part) => encode(text.encode(JSON.stringify(part)))).join('.')
  const key = await crypto.subtle.importKey('raw', text.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return { token: `${signed}.${encode(new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(signed))))}`, secret: SECRET }
}
