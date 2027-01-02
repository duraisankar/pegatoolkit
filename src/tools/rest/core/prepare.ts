/** From a request with variables to exactly what is sent, or why it can't be. */
import { authFor, KINDS, labelOf, paramOf, TOKEN_PARAMS, valueIn } from './auth.ts'
import { type Auth, isOn, nameOf, type Node, type Pair, scriptsOf, valueOf } from './postman.ts'
import { cutUrl, fillPath, type Url } from './url.ts'
import { type Lookup, Resolver } from './variables.ts'

export type Part = { name: string; text: string } | { name: string; file: File }
export type Content = { is: 'text'; text: string } | { is: 'form'; parts: Part[] } | { is: 'file'; file: File }
export interface Prepared {
  method: string
  url: string
  headers: [name: string, value: string][]
  /** Headers of the request that a browser does not let a page send. */
  dropped: [name: string, value: string][]
  content: Content | null
}
export interface Outcome {
  /** Null when there are problems. */
  ready: Prepared | null
  /** Why it can't be sent. */
  problems: string[]
  /** What will be other than the request says. */
  notes: string[]
}
/** The files that were chosen for a form field or a body. A collection only has their names. */
export type Files = (holder: object) => File[] | undefined

const TYPES: Record<string, string> = { json: 'application/json', xml: 'application/xml', html: 'text/html', javascript: 'application/javascript', text: 'text/plain' }
const TOKEN = /^[!#$%&'*+.^_`|~\dA-Za-z-]+$/
/** https://fetch.spec.whatwg.org/#forbidden-request-header, and User-Agent, which Chrome does not change. */
const KEPT_BACK = /^(accept-charset|accept-encoding|access-control-request-(headers|method|private-network)|connection|content-length|cookie2?|date|dnt|expect|host|keep-alive|origin|referer|set-cookie|te|trailer|transfer-encoding|upgrade|user-agent|via|proxy-.*|sec-.*)$/i
export const isKeptBack = (name: string, value = '') => KEPT_BACK.test(name) || (/^x-(http-method|http-method-override|method-override)$/i.test(name) && /(^|,)\s*(connect|trace|track)\s*(,|$)/i.test(value))

const list = (names: Iterable<string>) => [...names].join(', ')
const base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)))

/** Why a header can't be sent, or nothing. */
function badHeader(name: string, value: string): string {
  if (!TOKEN.test(name)) return `The header name "${name}" has characters that are not allowed.`
  if (/[\0\r\n]/.test(value)) return `The header ${name} has a line break, which is not allowed.`
  if (/[^\0-\xff]/.test(value)) return `The header ${name} has characters that can't be sent in a header, such as curly quotes or a dash that is no hyphen.`
  return ''
}

function checked(text: string, problems: string[]): string {
  const no = (why: string) => (problems.push(why), '')
  if (!text.trim()) return no('Enter a URL.')
  if (!/^https?:\/\//i.test(text.trim())) return no('Start the URL with https:// or http://.')
  try {
    const url = new URL(text)
    if (url.username || url.password) problems.push('A browser does not send a user name or password in a URL. Use Basic auth.')
    return url.href
  } catch {
    return no('This is not a URL that can be opened.')
  }
}

/** `showing` leaves `{{$guid}}` and the like as they are, as each sending gets its own. */
export function prepare(chain: Node[], lookup: Lookup, files: Files, showing = false): Outcome {
  const request = chain.at(-1)!.request ?? {}
  const values = new Resolver(lookup, showing)
  const problems: string[] = []
  const notes: string[] = []
  const gone = (what: string) => problems.push(`Enter ${what} again. It was not kept in this browser, as it is a secret.`)
  const fill = (pair: Pair, what: string) => {
    if (pair.secretRemoved) gone(what)
    return values.fill(valueOf(pair))
  }

  // Method
  const method = values.fill(request.method || 'GET').trim()
  if (!TOKEN.test(method)) problems.push(`"${method}" is not a method.`)
  else if (/^(connect|trace|track)$/i.test(method)) problems.push(`A browser can't send ${method.toUpperCase()}.`)

  // URL
  const url: Url = request.url ?? {}
  const given = [...(url.query ?? []).filter(isOn), ...(url.variable ?? [])]
  for (const q of given) if (q.secretRemoved) gone(q.key || 'a parameter')
  const cut = cutUrl(url.raw ?? '')
  // A variable can have the start of the URL, or all of it, so only what belongs to the page's own parts is made safe.
  const path = fillPath(cut.path, (name) => {
    const pair = url.variable?.find((v) => (v.key ?? v.id) === name)
    const value = pair ? values.fill(valueOf(pair)) : ''
    if (value === '' && !pair?.secretRemoved) problems.push(`Give the path parameter ${name} a value.`)
    return value.replace(/[/?#\\\s]/g, encodeURIComponent)
  })
  const query = cut.query === undefined ? '' : `?${values.fill(cut.query).replaceAll('#', '%23')}`
  let address = values.fill(cut.protocol + cut.host) + values.fill(path)
  // A variable with a whole URL may have a query of its own.
  address += query && address.includes('?') ? `&${query.slice(1)}` : query

  // Headers
  let headers: [string, string][] = []
  const dropped: [string, string][] = []
  for (const h of (request.header ?? []).filter(isOn)) {
    const name = values.fill(h.key ?? '').trim()
    const value = fill(h, `the header ${h.key}`)
    if (!name && !value) continue
    const bad = badHeader(name, value)
    if (bad) problems.push(bad)
    else (isKeptBack(name, value) ? dropped : headers).push([name, value])
  }

  // Authorization
  const found = authFor(chain)
  const auth = found?.auth
  /** Where to change it. */
  const place = found && found.from !== chain.at(-1) ? `Auth of ${nameOf(found.from) || 'the folder'}` : 'Auth'
  if (auth && auth.type !== 'noauth') {
    const kind = KINDS.find((k) => k.type === auth.type)
    const get = (key: string) => {
      const pair = paramOf(auth, key)
      if (pair) return fill(pair, `the ${kind!.params.find((p) => p.key === key)!.label.toLowerCase()} in ${place}`)
      return kind!.params.find((p) => p.key === key)!.first ?? ''
    }
    const add = (name: string, value: string) => {
      const bad = badHeader(name, value)
      if (bad) return void problems.push(bad)
      const others = headers.filter(([n]) => n.toLowerCase() !== name.toLowerCase())
      if (others.length < headers.length) notes.push(`The header ${name} is replaced by the one from Auth.`)
      headers = others
      if (isKeptBack(name, value)) dropped.push([name, value])
      else headers.push([name, value])
    }
    const addToUrl = (name: string, value: string) => (address += `${address.includes('?') ? '&' : '?'}${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    const lacks = (value: string, key: string) => value === '' && !paramOf(auth, key)?.secretRemoved
    if (!kind) problems.push(`The auth of type ${labelOf(auth.type)} can't be used here. Choose another in ${place}.`)
    else if (auth.type === 'basic') add('Authorization', `Basic ${base64(`${get('username')}:${get('password')}`)}`)
    else if (auth.type === 'bearer') {
      const token = get('token')
      if (lacks(token, 'token')) problems.push(`Enter the token in ${place}.`)
      else add('Authorization', `Bearer ${token}`)
    } else if (auth.type === 'apikey') {
      const [name, value] = [get('key'), get('value')]
      if (!name || lacks(value, 'value')) problems.push(`Enter the name and value of the API key in ${place}.`)
      else if (get('in') === 'query') addToUrl(name, value)
      else add(name, value)
    } else {
      const token = get('accessToken')
      if (lacks(token, 'accessToken')) problems.push(`Get a token in ${place} first, or paste one there.`)
      else if (get('addTokenTo') === 'queryParams') addToUrl('access_token', token)
      else add('Authorization', `${get('headerPrefix')} ${token}`.trim())
    }
  }

  // Body
  const has = (name: string) => headers.some(([n]) => n.toLowerCase() === name)
  const body = request.body
  const mode = body && !body.disabled ? (body.mode ?? '') : ''
  let content: Content | null = null
  const filesOf = (holder: object, what: string) => {
    const chosen = files(holder)
    if (!chosen?.length) problems.push(`Choose the file for ${what}. A collection has only its name.`)
    return chosen ?? []
  }
  const inGet = /^(get|head)$/i.test(method)
  const pruned = inGet && !chain.some((n) => n.protocolProfileBehavior?.disableBodyPruning)
  if (mode === 'raw' ? body!.raw : mode === 'urlencoded' ? body!.urlencoded?.some(isOn) : mode === 'formdata' ? body!.formdata?.some(isOn) : mode) {
    if (pruned) notes.push(`The body is not sent, as the method is ${method.toUpperCase()}.`)
    else if (inGet) problems.push(`A browser can't send a body with ${method.toUpperCase()}. Use another method, or set Body to None.`)
    else if (mode === 'raw') {
      content = { is: 'text', text: values.fill(body!.raw!) }
      if (!has('content-type')) headers.push(['Content-Type', TYPES[body!.options?.raw?.language ?? 'text'] ?? 'text/plain'])
    } else if (mode === 'urlencoded') {
      const fields = body!.urlencoded!.filter(isOn).map((p) => [values.fill(p.key ?? ''), fill(p, `the form field ${p.key}`)])
      content = { is: 'text', text: new URLSearchParams(fields).toString() }
      if (!has('content-type')) headers.push(['Content-Type', 'application/x-www-form-urlencoded'])
    } else if (mode === 'formdata') {
      const parts: Part[] = []
      for (const p of body!.formdata!.filter(isOn)) {
        const name = values.fill(p.key ?? '')
        if (p.type === 'file') for (const file of filesOf(p, `the form field ${name}`)) parts.push({ name, file: p.contentType ? new File([file], file.name, { type: p.contentType }) : file })
        else {
          if (p.contentType) notes.push(`A browser does not send the content type of the form field ${name}.`)
          parts.push({ name, text: fill(p, `the form field ${p.key}`) })
        }
      }
      content = { is: 'form', parts }
      if (has('content-type')) {
        headers = headers.filter(([n]) => n.toLowerCase() !== 'content-type')
        notes.push('The header Content-Type is not used, as the browser writes the one that form data needs.')
      }
    } else if (mode === 'file') {
      const [file] = filesOf(body!.file ?? body!, 'the body')
      if (file) {
        content = { is: 'file', file }
        if (!has('content-type') && file.type) headers.push(['Content-Type', file.type])
      }
    } else problems.push(`A body of type ${mode} can't be sent here.`)
  }

  const href = values.failed ? '' : checked(address, problems)
  if (values.missing.size) problems.push(`No value for ${list(values.missing)}. Choose the right environment, or add ${values.missing.size === 1 ? 'it' : 'them'} to its variables.`)
  if (values.loops.size) problems.push(`The value of ${list(values.loops)} refers to itself.`)
  if (values.removed.size) gone(`the value of ${list(values.removed)}`)
  if (dropped.length) notes.push(`A browser does not let a page send ${dropped.length === 1 ? 'this header' : 'these headers'}: ${list(new Set(dropped.map(([n]) => n)))}.`)
  if (chain.some((n) => n.protocolProfileBehavior?.followRedirects === false)) notes.push('Redirects are followed, as a browser does not show them to a page.')
  const scripts = scriptsOf(chain).length
  if (scripts) notes.push(`${scripts === 1 ? 'A script is' : `${scripts} scripts are`} not run. What ${scripts === 1 ? 'it sets or checks' : 'they set or check'} is missing.`)
  return { ready: problems.length ? null : { method, url: href, headers, dropped, content }, problems: [...new Set(problems)], notes: [...new Set(notes)] }
}

/** The request for a token with client credentials. */
export function prepareToken(auth: Auth, lookup: Lookup): Outcome {
  const values = new Resolver(lookup)
  const problems: string[] = []
  const get = (key: string) => {
    const param = TOKEN_PARAMS.find((p) => p.key === key)!
    if (paramOf(auth, key)?.secretRemoved) problems.push(`Enter the ${param.label.toLowerCase()} again. It was not kept in this browser, as it is a secret.`)
    return values.fill(valueIn(auth, param))
  }
  const [address, id, secret, scope] = [get('accessTokenUrl'), get('clientId'), get('clientSecret'), get('scope')]
  if (!id) problems.push('Enter the client ID.')
  const fields: [string, string][] = [['grant_type', 'client_credentials']]
  if (scope) fields.push(['scope', scope])
  const headers: [string, string][] = [['Accept', 'application/json'], ['Content-Type', 'application/x-www-form-urlencoded']] // prettier-ignore
  if (get('client_authentication') === 'body') fields.push(['client_id', id], ['client_secret', secret])
  else headers.push(['Authorization', `Basic ${base64(`${id}:${secret}`)}`])
  if (values.missing.size) problems.push(`No value for ${list(values.missing)}.`)
  if (values.loops.size) problems.push(`The value of ${list(values.loops)} refers to itself.`)
  if (values.removed.size) problems.push(`Enter the value of ${list(values.removed)} again. It was not kept in this browser, as it is a secret.`)
  const url = values.failed ? '' : checked(address, problems)
  return { ready: problems.length ? null : { method: 'POST', url, headers, dropped: [], content: { is: 'text', text: new URLSearchParams(fields).toString() } }, problems, notes: [] }
}
/** The token in the answer, and for how many seconds it is valid, when it says so. */
export function readToken(text: string): { token: string; seconds: number | null } | null {
  try {
    const { access_token: token, expires_in: seconds } = JSON.parse(text)
    return typeof token === 'string' && token ? { token, seconds: Number(seconds) || null } : null
  } catch {
    return null
  }
}
