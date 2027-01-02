/** The kinds of authorization, and the values each needs. */
import { type Auth, isOn, nameOf, type Node, type Pair, valueOf } from './postman.ts'
import { isSecretOfAuth } from './secrets.ts'

export interface Param {
  key: string
  label: string
  /** What counts when a collection has none, as in Postman. */
  first?: string
  choices?: [value: string, label: string][]
}
export const KINDS: { type: string; label: string; params: Param[] }[] = [
  { type: 'noauth', label: 'No auth', params: [] },
  { type: 'basic', label: 'Basic', params: [{ key: 'username', label: 'User name' }, { key: 'password', label: 'Password' }] }, // prettier-ignore
  { type: 'bearer', label: 'Bearer token', params: [{ key: 'token', label: 'Token' }] },
  {
    type: 'apikey',
    label: 'API key',
    params: [
      { key: 'key', label: 'Name' },
      { key: 'value', label: 'Value' },
      { key: 'in', label: 'Sent in', first: 'header', choices: [['header', 'Header'], ['query', 'URL parameter']] }, // prettier-ignore
    ],
  },
  {
    type: 'oauth2',
    label: 'OAuth 2.0',
    params: [
      { key: 'accessToken', label: 'Access token' },
      { key: 'addTokenTo', label: 'Sent in', first: 'header', choices: [['header', 'Header'], ['queryParams', 'URL parameter']] }, // prettier-ignore
      { key: 'headerPrefix', label: 'Before the token', first: 'Bearer' },
    ],
  },
]
/** What it takes to get a token with client credentials. */
export const TOKEN_PARAMS: Param[] = [
  { key: 'accessTokenUrl', label: 'Token URL' },
  { key: 'clientId', label: 'Client ID' },
  { key: 'clientSecret', label: 'Client secret' },
  { key: 'scope', label: 'Scope' },
  { key: 'client_authentication', label: 'Client sent in', first: 'header', choices: [['header', 'Basic auth header'], ['body', 'Body']] }, // prettier-ignore
]
/** What a kind is called in Postman. Those not in KINDS are kept, but can't be used. */
export const labelOf = (type: string) => KINDS.find((k) => k.type === type)?.label ?? type

const listOf = (auth: Auth): Pair[] => (Array.isArray(auth[auth.type]) ? (auth[auth.type] as Pair[]) : [])
export const paramOf = (auth: Auth, key: string) => listOf(auth).find((p) => p.key === key && isOn(p))
/** Sets a value in place, and adds it when it is new. */
export function setParam(auth: Auth, key: string, value: string) {
  if (!Array.isArray(auth[auth.type])) auth[auth.type] = []
  const pair = paramOf(auth, key)
  if (pair) {
    pair.value = value
    delete pair.secretRemoved
  } else (auth[auth.type] as Pair[]).push({ key, value, type: 'string' })
}
export const valueIn = (auth: Auth, param: Param) => {
  const pair = paramOf(auth, param.key)
  return pair ? valueOf(pair) : (param.first ?? '')
}
export { isSecretOfAuth }

/** The authorization that holds for a node, and the one in the chain that has it: itself, or what it is in. */
export function authFor(chain: Node[]): { auth: Auth; from: Node } | null {
  for (const node of chain.toReversed()) {
    const auth = node.request ? node.request.auth : node.auth
    if (auth?.type) return { auth, from: node }
  }
  return null
}
export const inherits = (from: Node | undefined, node: Node) => (from && from !== node ? nameOf(from) : '')
