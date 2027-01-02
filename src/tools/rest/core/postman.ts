/**
 * Postman collections and environments. The JSON of a collection, as version
 * 2.1 has it, is what the tool holds and edits, so what it does not know stays
 * in it and is exported again.
 */
import { FileError, listEntries, packedEntry, inflate } from '#shared/core/zip.ts'
import { setRaw, writeUrl, type Url } from './url.ts'

/** A parameter, header, form field or variable. Postman may leave out any of it, or have null. */
export interface Pair {
  key?: string | null
  value?: unknown
  disabled?: boolean
  /** Environments have this in place of `disabled`. */
  enabled?: boolean
  type?: string
  description?: string | { content?: string } | null
  /** The files of a form field, as named on the computer that exported it. */
  src?: string | string[] | null
  contentType?: string
  /** It had a secret that was not stored. Only in this tool, never exported. */
  secretRemoved?: boolean
}
/** What a kind of authorization needs is in a list with its name, such as `basic`. */
export interface Auth {
  type: string
  [kind: string]: unknown
}
export interface Body {
  mode?: string
  raw?: string
  urlencoded?: Pair[]
  formdata?: Pair[]
  file?: { src?: string | null; content?: string }
  options?: { raw?: { language?: string } }
  disabled?: boolean
}
export interface Request {
  method?: string
  url?: Url
  header?: Pair[]
  body?: Body | null
  auth?: Auth | null
  description?: string | { content?: string } | null
}
interface Event {
  listen?: string
  disabled?: boolean
  script?: { exec?: string | string[] }
}
/** A request, a folder or a collection: what has a name, and can have authorization and scripts. */
export interface Node {
  id?: string
  name?: string
  description?: string | { content?: string } | null
  /** Only of a folder or collection. */
  item?: Node[]
  auth?: Auth | null
  request?: Request
  response?: unknown[]
  event?: Event[]
  variable?: Pair[]
  protocolProfileBehavior?: { disableBodyPruning?: boolean; followRedirects?: boolean }
}
export interface Collection extends Node {
  info: { _postman_id?: string; name: string; schema?: string; description?: Node['description'] }
  item: Node[]
}
export interface Environment {
  id?: string
  name: string
  values: Pair[]
  /** "globals" for the variables that hold in every environment. */
  _postman_variable_scope?: string
}

export const SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export const isFolder = (node: Node) => Array.isArray(node.item)
export const nameOf = (node: Node): string => (node as Partial<Collection>).info?.name ?? node.name ?? ''
/** A description is a text, or an object that has one. */
export const textOf = (description: Node['description']): string => (typeof description === 'string' ? description : (description?.content ?? ''))
/** The value of a pair as text. Files can have numbers and true or false there. */
export const valueOf = (pair: Pair | undefined): string => (pair?.value === undefined || pair.value === null ? '' : typeof pair.value === 'object' ? JSON.stringify(pair.value) : String(pair.value))
export const isOn = (pair: Pair) => !pair.disabled && pair.enabled !== false

/** The names of the scripts that Postman would run for a request with these around it, outermost first. */
export function scriptsOf(chain: Node[]): { where: string; when: string; code: string }[] {
  return chain.flatMap((node) =>
    (Array.isArray(node.event) ? node.event : []).flatMap((e) => {
      const code = [e.script?.exec ?? []].flat().join('\n')
      return e.disabled || !code.trim() ? [] : [{ where: nameOf(node), when: e.listen === 'test' ? 'after the response' : 'before the request', code }]
    }),
  )
}

/** The way from a collection to something in it, both included. Null when it is not there. */
export function pathTo(root: Node, node: Node): Node[] | null {
  if (root === node) return [root]
  for (const child of root.item ?? []) {
    const rest = pathTo(child, node)
    if (rest) return [root, ...rest]
  }
  return null
}
export function countRequests(node: Node): number {
  return isFolder(node) ? node.item!.reduce((sum, n) => sum + countRequests(n), 0) : 1
}

// Making new ones

export const newRequest = (name = 'New request'): Node => ({ name, request: { method: 'GET', header: [], url: { raw: '' } }, response: [] })
export const newFolder = (): Node => ({ name: 'New folder', item: [] })
export const newCollection = (name = 'My requests'): Collection => ({ info: { _postman_id: crypto.randomUUID(), name, schema: SCHEMA }, item: [] })
export const newEnvironment = (name = 'New environment'): Environment => ({ id: crypto.randomUUID(), name, values: [], _postman_variable_scope: 'environment' })

// Reading

export interface Imported {
  collections: Collection[]
  environments: Environment[]
  /** What the user should know of it. */
  notes: string[]
}

/** Far more than any collection, and still quick to read. */
const LIMIT = 100e6
const OLD = 'is a collection in the old v1 format. In Postman, export it again and choose Collection v2.1.'

/** Keeps a value of a variable as it is written when a number would change it, such as one with 20 digits. */
function parse(text: string): unknown {
  const keep = (key: string, value: unknown, context?: { source?: string }) => (key === 'value' && typeof value === 'number' && context?.source !== undefined && context.source !== String(value) ? context.source : value)
  return JSON.parse(text, keep as (key: string, value: unknown) => unknown)
}

/** Version 2.0 has the values of an authorization as an object, 2.1 as a list. */
function normalAuth(holder: { auth?: Auth | null }) {
  const { auth } = holder
  if (!isObject(auth)) return
  for (const [kind, values] of Object.entries(auth)) {
    if (kind !== 'type' && isObject(values)) auth[kind] = Object.entries(values).map(([key, value]) => ({ key, value, type: typeof value === 'string' ? 'string' : 'any' }))
  }
}
function normalRequest(holder: Record<string, unknown>, name: string): boolean {
  if (typeof holder[name] === 'string') holder[name] = { method: 'GET', url: holder[name] }
  const request = holder[name]
  if (!isObject(request)) return false
  normalAuth(request as Request)
  if (typeof request.header === 'string') {
    request.header = request.header.split(/\r?\n/).filter((l) => l.trim()).map((line) => {
      const at = line.indexOf(':')
      return at < 0 ? { key: line.trim(), value: '' } : { key: line.slice(0, at).trim(), value: line.slice(at + 1).trim() }
    }) // prettier-ignore
  }
  if (typeof request.url === 'string') request.url = setRaw({}, request.url)
  if (!isObject(request.url)) return false
  const url = request.url as Url
  if (typeof url.raw !== 'string') {
    request.url = setRaw(url, writeUrl(url))
    return false
  }
  // Some tools write the two parts of a URL so that they do not agree.
  const now = setRaw(structuredClone(url), url.raw)
  const query = (u: Url) => JSON.stringify((u.query ?? []).filter(isOn).map((q) => [q.key || null, q.value ?? null]))
  const named = (url.variable ?? []).map((v) => v.key ?? v.id)
  if (query(now) === query(url) && (now.variable ?? []).every((v) => named.includes(v.key ?? v.id))) return false
  // Those that only the list has are kept, but off.
  const lost = query(now) === query(url) ? [] : (url.query ?? []).filter((q) => isOn(q) && !now.query?.some((n) => isOn(n) && (n.key ?? '') === (q.key ?? '') && (n.value ?? '') === (q.value ?? '')))
  const differs = query(now) !== query(url) && (url.query ?? []).some(isOn)
  request.url = lost.length ? { ...now, query: [...(now.query ?? []), ...lost.map((q) => ({ ...q, disabled: true }))] } : now
  return differs
}

/** Makes an item what the tool expects, and counts the URLs that did not agree with their parameters. */
function normal(node: Node): number {
  normalAuth(node)
  if (isFolder(node)) {
    node.item = node.item!.filter(isObject)
    return node.item.reduce((sum, child) => sum + normal(child), 0)
  }
  const holder = node as Record<string, unknown>
  const differs = normalRequest(holder, 'request')
  if (!isObject(holder.request)) holder.request = newRequest().request
  for (const example of Array.isArray(node.response) ? node.response : []) if (isObject(example) && example.originalRequest) normalRequest(example, 'originalRequest')
  return differs ? 1 : 0
}

/** Reads the JSON of one file. Null when it is nothing of Postman. */
function take(json: unknown, name: string, out: Imported): boolean {
  if (!isObject(json)) return false
  // Postman's API puts them in an object, and its export of everything in lists.
  if (isObject(json.collection)) return take(json.collection, name, out)
  if (isObject(json.environment)) return take(json.environment, name, out)
  if (Array.isArray(json.collections) && (Array.isArray(json.environments) || Array.isArray(json.globals))) {
    for (const part of [...json.collections, ...((json.environments as unknown[]) ?? [])]) take(part, name, out)
    const globals = json.globals
    if (Array.isArray(globals) && globals.length) out.environments.push({ name: 'Globals', values: globals.filter(isObject), _postman_variable_scope: 'globals' })
    return true
  }
  if (Array.isArray(json.requests) && !json.item) {
    out.notes.push(`${typeof json.name === 'string' ? json.name : name} ${OLD}`)
    return true
  }
  if (isObject(json.info) && Array.isArray(json.item)) {
    const collection = json as unknown as Collection
    collection.info.name = String(collection.info.name ?? name)
    collection.info.schema = SCHEMA
    const differ = normal(collection)
    if (differ) out.notes.push(`${collection.info.name}: the URL and the list of parameters differ in ${differ} ${differ === 1 ? 'request' : 'requests'}. The URL is used, and parameters that only the list has are turned off.`)
    out.collections.push(collection)
    return true
  }
  if (Array.isArray(json.values)) {
    const environment = json as unknown as Environment
    environment.name = String(environment.name ?? (environment._postman_variable_scope === 'globals' ? 'Globals' : name))
    environment.values = environment.values.filter(isObject)
    out.environments.push(environment)
    return true
  }
  return false
}

/** Reads an exported file, or a zip of them. Throws when there is nothing to open in it. */
export async function readExport(file: Blob, name: string): Promise<Imported> {
  const out: Imported = { collections: [], environments: [], notes: [] }
  const start = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  if (start[0] !== 0x50 || start[1] !== 0x4b) {
    if (!readText(await bytesOf(file, name), name, out)) throw new FileError(`${name} is not a Postman collection or environment.`)
  } else {
    const entries = (await listEntries(file)).filter((e) => !e.name.endsWith('/') && !e.name.startsWith('__MACOSX/'))
    const left: string[] = []
    let total = 0
    for (const entry of entries) {
      if (!/\.json$/i.test(entry.name)) {
        left.push(entry.name)
        continue
      }
      if ((total += entry.size) > LIMIT) throw new FileError(`${name} has more than ${LIMIT / 1e6} MB of JSON. Unzip it, and import fewer files at a time.`)
      const packed = await packedEntry(file, entry)
      const parts: Uint8Array<ArrayBuffer>[] = []
      if (entry.method === 0) parts.push(new Uint8Array(await packed.arrayBuffer()))
      else for await (const chunk of inflate(packed, entry.size)) parts.push(chunk.slice())
      const short = entry.name.split('/').at(-1)!
      // The list of what is in Postman's own export.
      if (!readText(new Uint8Array(await new Blob(parts).arrayBuffer()), short, out) && short !== 'archive.json') left.push(entry.name)
    }
    if (!out.collections.length && !out.environments.length && !out.notes.length) throw new FileError(`${name} has no Postman collection or environment.`)
    if (left.length) out.notes.push(`Not imported from ${name}, as they are not from Postman: ${left.slice(0, 5).join(', ')}${left.length > 5 ? ` and ${left.length - 5} more` : ''}.`)
  }
  if (!out.collections.length && !out.environments.length) throw new FileError(out.notes.join(' '))
  return out
}
async function bytesOf(file: Blob, name: string) {
  if (file.size > LIMIT) throw new FileError(`${name} is larger than ${LIMIT / 1e6} MB.`)
  return new Uint8Array(await file.arrayBuffer())
}
function readText(bytes: Uint8Array<ArrayBuffer>, name: string, out: Imported): boolean {
  let json: unknown
  try {
    json = parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new FileError(`${name} is not valid JSON, so it could not be read.`)
  }
  return take(json, name.replace(/(\.postman_(collection|environment|globals))?\.json$/i, ''), out)
}

/** The text of a file that Postman can import. */
export const writeExport = (doc: Collection | Environment): string => `${JSON.stringify(doc, null, '\t')}\n`
