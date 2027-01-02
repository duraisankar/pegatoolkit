/** Checks a signature with a key that the user has. Runs in the browser, which has the cryptography built in. */
import { type Bytes, decode } from './base64.ts'
import { publicKeyIn } from './der.ts'
import { isNone, type Token } from './token.ts'

interface Algorithm {
  /** The kind of key, as in a JWK. */
  kty: 'oct' | 'RSA' | 'EC' | 'OKP'
  /** What the key is called in a message. */
  key: string
  crv?: string
  import: RsaHashedImportParams | EcKeyImportParams | HmacImportParams | AlgorithmIdentifier
  verify: AlgorithmIdentifier | RsaPssParams | EcdsaParams
  /** Bytes of a signature, where that does not depend on the key. */
  size?: number
}
const ALGORITHMS = new Map<string, Algorithm>()
for (const bits of [256, 384, 512]) {
  const hash = `SHA-${bits}`
  ALGORITHMS.set(`HS${bits}`, { kty: 'oct', key: 'shared secret', import: { name: 'HMAC', hash }, verify: 'HMAC', size: bits / 8 })
  ALGORITHMS.set(`RS${bits}`, { kty: 'RSA', key: 'RSA key', import: { name: 'RSASSA-PKCS1-v1_5', hash }, verify: 'RSASSA-PKCS1-v1_5' })
  ALGORITHMS.set(`PS${bits}`, { kty: 'RSA', key: 'RSA key', import: { name: 'RSA-PSS', hash }, verify: { name: 'RSA-PSS', saltLength: bits / 8 } })
}
for (const [alg, crv, hash, size] of [['ES256', 'P-256', 'SHA-256', 64], ['ES384', 'P-384', 'SHA-384', 96], ['ES512', 'P-521', 'SHA-512', 132]] as const) // prettier-ignore
  ALGORITHMS.set(alg, { kty: 'EC', key: `${crv} key`, crv, import: { name: 'ECDSA', namedCurve: crv }, verify: { name: 'ECDSA', hash }, size })
for (const alg of ['EdDSA', 'Ed25519']) ALGORITHMS.set(alg, { kty: 'OKP', key: 'Ed25519 key', crv: 'Ed25519', import: 'Ed25519', verify: 'Ed25519', size: 64 })

/** How a shared secret is written. Never guessed, as most texts are also valid Base64. */
export type SecretForm = 'text' | 'base64' | 'jwk'
export type Check =
  | { is: 'right'; notes: string[] }
  | { is: 'wrong'; notes: string[] }
  /** It could not be checked. */
  | { is: 'unknown'; why: string }

/** What is needed to check a token: a secret, a public key, or nothing when it can't be checked. */
export function needs(token: Token): { is: 'secret' | 'key' } | { is: 'nothing'; why: string } {
  const nothing = (why: string) => ({ is: 'nothing' as const, why })
  if (!token.payload) return nothing('The token is encrypted, so there is no signature to check here.')
  if (isNone(token.alg)) return nothing('The header says that the token is not signed. Anyone can make or change such a token.')
  if (token.alg === null) return nothing('The header does not say how the token is signed.')
  const algorithm = ALGORITHMS.get(token.alg)
  if (!algorithm) return nothing(`This page can't check signatures made with ${token.alg}.`)
  if (!token.signature.length) return nothing('The token has no signature to check.')
  if (token.header.members!.some((m) => m.name === 'b64')) return nothing("The header has b64, which changes what is signed. This page can't check that.")
  return { is: algorithm.kty === 'oct' ? 'secret' : 'key' }
}

/** Ends a check that can't be made, with the reason. */
class Cant extends Error {}

interface Jwk {
  kty?: unknown
  kid?: unknown
  alg?: unknown
  use?: unknown
  crv?: unknown
  [name: string]: unknown
}
function jwksIn(text: string): Jwk[] {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Cant('This starts like a JWK, but it is not valid JSON.')
  }
  const { keys } = value as { keys?: unknown }
  return (Array.isArray(keys) ? keys : [value]).filter((k): k is Jwk => typeof k === 'object' && k !== null)
}
/** Only what makes the key, as the browser refuses one whose other values it does not expect. */
const bare = (k: Jwk): JsonWebKey => Object.fromEntries(['kty', 'n', 'e', 'crv', 'x', 'y', 'k'].filter((name) => typeof k[name] === 'string').map((name) => [name, k[name]]))

interface Key {
  key: CryptoKey
  notes: string[]
}
async function fromJwks(text: string, token: Token, algorithm: Algorithm): Promise<Key[]> {
  const all = jwksIn(text)
  const same = all.filter((k) => k.kty === algorithm.kty && (!algorithm.crv || k.crv === algorithm.crv))
  if (!same.length) throw new Cant(`There is no ${algorithm.key} here, which ${token.alg} needs.`)
  const fit = same.filter((k) => (k.alg === undefined || k.alg === token.alg) && (k.use === undefined || k.use === 'sig'))
  if (!fit.length) throw new Cant(`The ${algorithm.key} here is not meant for ${token.alg} signatures, by its alg or use.`)
  const named = fit.filter((k) => token.kid !== null && k.kid === token.kid)
  const notes: string[] = []
  if (token.kid !== null && !named.length) notes.push(`The token names the key ${token.kid}, and no key here has that kid. A server would probably not find the key.`)
  const found: Key[] = []
  for (const k of named.length ? named : fit) {
    const own = [...notes]
    if (k.d !== undefined) own.push('This JWK has the private key too. It is not needed here, and best kept to yourself.')
    try {
      found.push({ key: await crypto.subtle.importKey('jwk', bare(k), algorithm.import, false, ['verify']), notes: own })
    } catch {
      // Said below when no other can be read.
    }
  }
  if (!found.length) throw new Cant(`The ${algorithm.key} here could not be read. A value of it is missing or wrong.`)
  return found
}

async function fromPem(text: string, token: Token, algorithm: Algorithm): Promise<Key> {
  if (/PRIVATE KEY/.test(text)) throw new Cant('This is a private key, which should stay where it is. Use its public key or certificate.')
  const block = /-----BEGIN ([^-]+)-----([^-]*)-----END/.exec(text)
  const { bytes, broken } = decode((block?.[2] ?? text).replace(/\s/g, ''))
  const { kind, key } = publicKeyIn(bytes)
  if (kind === 'rsa' && block) throw new Cant("This RSA key has an older form, which the browser can't read. To change it, run: openssl rsa -RSAPublicKey_in -in key.pem -pubout")
  if (broken || (kind !== 'key' && kind !== 'certificate')) throw new Cant('This could not be read as a public key. Paste a key or certificate in PEM form, with its BEGIN and END lines, or a JWK or JWK set.')
  const notes: string[] = []
  if (kind === 'certificate') notes.push('Only the key in the certificate was used. Its dates and who issued it are not checked.')
  if (text.split('-----BEGIN').length > 2) notes.push('There is more than one here. Only the first was used.')
  try {
    return { key: await crypto.subtle.importKey('spki', key, algorithm.import, false, ['verify']), notes }
  } catch {
    throw new Cant(`This is not ${/^(RSA|Ed)/.test(algorithm.key) ? 'an' : 'a'} ${algorithm.key}, which ${token.alg} needs.`)
  }
}

async function fromSecret(text: string, form: SecretForm, token: Token, algorithm: Algorithm): Promise<Key[]> {
  if (form === 'jwk') return fromJwks(text, token, algorithm)
  let bytes: Bytes = new TextEncoder().encode(text)
  const notes: string[] = []
  if (form === 'base64') {
    const read = decode(text.replace(/\s/g, ''))
    if (read.broken || !read.bytes.length) throw new Cant('This secret is not valid Base64. If it is the secret itself, choose Text.')
    bytes = read.bytes
  } else if (text.trim() !== text) notes.push('The secret starts or ends with a space or line break, which counts as a part of it.')
  if (bytes.length < algorithm.size!) notes.push(`The secret has ${bytes.length} bytes. ${token.alg} needs at least ${algorithm.size}, so many programs refuse it.`)
  return [{ key: await crypto.subtle.importKey('raw', bytes, algorithm.import, false, ['verify']), notes }]
}

/** Checks the signature of a token for which `needs` named something. */
export async function verify(token: Token, key: string, form: SecretForm): Promise<Check> {
  const needed = needs(token)
  if (needed.is === 'nothing') return { is: 'unknown', why: needed.why }
  const algorithm = ALGORITHMS.get(token.alg!)!
  try {
    const keys = needed.is === 'secret' ? await fromSecret(key, form, token, algorithm) : /^\s*[{[]/.test(key) ? await fromJwks(key, token, algorithm) : [await fromPem(key, token, algorithm)]
    const signed = new TextEncoder().encode(token.signed)
    for (const k of keys) if (await crypto.subtle.verify(algorithm.verify, k.key, token.signature, signed)) return { is: 'right', notes: k.notes }
    const notes = [...new Set(keys.flatMap((k) => k.notes))]
    if (algorithm.size && token.signature.length !== algorithm.size) notes.unshift(`The signature has ${token.signature.length} bytes, and ${token.alg} always has ${algorithm.size}.`)
    if (keys.length > 1) notes.unshift(`None of the ${keys.length} keys that could fit does.`)
    return { is: 'wrong', notes }
  } catch (e) {
    if (e instanceof Cant) return { is: 'unknown', why: e.message }
    return { is: 'unknown', why: `The browser could not check this signature (${(e as Error).name}).` }
  }
}
