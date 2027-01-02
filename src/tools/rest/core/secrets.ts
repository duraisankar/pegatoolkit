/**
 * What is a secret in a collection, and the same collection without them.
 * Only names and places tell, so a secret in a raw body, a path, a script or a
 * note is not found. The page says so.
 */
import type { Auth, Pair } from './postman.ts'
import { cutUrl, readQuery } from './url.ts'

const SECRET = /passw|passphrase|(^|[-_. ])(pass|pwd|auth|jwt|sid)($|[-_. ])|pwd|secret|token|api[-_. ]?key|private[-_. ]?key|access[-_. ]?key|subscription[-_. ]?key|authorization|cookie|credential|signature|session/i
/** Names such as accessTokenUrl, whose value only says something about a secret. */
const ABOUT = /(url|uri|endpoint|type|name|prefix|expiry|expires|expires[-_]?in)$/i
export const isSecretName = (name: string) => SECRET.test(name) && !ABOUT.test(name)

/** Only names of variables, perhaps after a word such as Bearer. That gives nothing away. */
const isReference = (value: string) => /\{\{[^{}]+\}\}/.test(value) && /^\s*(basic|bearer|token|digest)?[\s:]*$/i.test(value.replace(/\{\{[^{}]+\}\}/g, ''))
const gives = (value: unknown) => value !== undefined && value !== null && value !== '' && typeof value !== 'boolean' && !(typeof value === 'string' && isReference(value))

/** What an authorization has besides secrets. Anything else in it, also what this tool does not know, counts as one. */
const OPEN = new Set(['username', 'user', 'key', 'in', 'addTokenTo', 'headerPrefix', 'tokenName', 'tokenType', 'grant_type', 'authUrl', 'accessTokenUrl', 'refreshTokenUrl', 'redirect_uri', 'clientId', 'scope', 'client_authentication', 'algorithm', 'realm', 'qop', 'service', 'region', 'signatureMethod', 'version', 'useBrowser', 'challengeAlgorithm', 'audience', 'resource'])
export const isSecretOfAuth = (name: string) => !OPEN.has(name)

/** Whether the value of a pair is not stored. */
export const isSecret = (pair: Pair) => gives(pair.value) && (pair.type === 'secret' || isSecretName(pair.key ?? ''))

/** The start of a URL without the password that can be before an @. */
function hostWithout(host: string): string {
  const at = host.lastIndexOf('@')
  return at < 0 ? host : `${host.slice(0, at).split(':')[0]}@${host.slice(at + 1)}`
}
/** A URL without the values of secret parameters, a password and what is after the #. */
function urlWithout(raw: string): string {
  const { protocol, host, path, query, hash } = cutUrl(raw)
  const safe = readQuery(query).map(({ key, value }) => (value === null ? key : `${key}=${isSecretName(key) && gives(value) ? '' : value}`))
  const end = hash === undefined ? '' : isSecretName(readQuery(hash)[0]?.key ?? '') ? '#' : `#${hash}`
  return `${protocol}${hostWithout(host)}${path}${query === undefined ? '' : `?${safe.join('&')}`}${end}`
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const emptied = (pair: Record<string, unknown>) => ({ ...pair, value: '', secretRemoved: true })

function authWithout(auth: Auth): Auth {
  const out: Auth = { type: auth.type }
  for (const [kind, values] of Object.entries(auth)) {
    if (kind === 'type') continue
    out[kind] = Array.isArray(values) ? values.map((p) => (isObject(p) && isSecretOfAuth(String(p.key)) && gives(p.value) ? emptied(p) : p)) : isObject(values) ? {} : values
  }
  return out
}

/** A copy without secrets. Where one was, it has `secretRemoved`. Goes through all there is, also what the tool does not know. */
export function withoutSecrets<T>(json: T): T {
  const walk = (value: unknown, name: string): unknown => {
    if (Array.isArray(value)) return value.map((v) => (name === 'cookie' && isObject(v) && gives(v.value) ? emptied(v) : walk(v, '')))
    if (!isObject(value)) return value
    if (name === 'auth' && typeof value.type === 'string') return authWithout(value as Auth)
    const out: Record<string, unknown> = {}
    for (const [key, v] of Object.entries(value)) {
      if (typeof v !== 'string') out[key] = walk(v, key)
      else if (name === 'url' || name === 'originalRequest' || name === 'request') out[key] = key === 'raw' || key === 'url' ? urlWithout(v) : key === 'hash' && isSecretName(readQuery(v)[0]?.key ?? '') ? '' : v
      else out[key] = key !== 'key' && key !== 'name' && isSecretName(key) && gives(v) ? '' : v
    }
    // Its parts are cut at dots, and a password can have those.
    const host = name === 'url' ? [value.host ?? []].flat().join('.') : ''
    if (host.includes('@')) out.host = [hostWithout(host)]
    return 'key' in value && isSecret(value as Pair) ? emptied(out) : out
  }
  return walk(json, '') as T
}

/** Where secrets were left out, such as to count them. */
export function countRemoved(json: unknown): number {
  if (typeof json !== 'object' || json === null) return 0
  const here = (json as Pair).secretRemoved ? 1 : 0
  return Object.values(json).reduce((sum: number, v) => sum + countRemoved(v), here)
}
/** A copy without this tool's marks, for other programs. */
export function withoutMarks<T>(json: T): T {
  return JSON.parse(JSON.stringify(json, (key, value) => (key === 'secretRemoved' || key === 'bodyRemoved' ? undefined : value)))
}
