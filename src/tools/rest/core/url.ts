/**
 * URLs as Postman has them: the text, and its parts. The text is what counts.
 * The parts are made from it again when it changes, as Postman reads them.
 */
import type { Pair } from './postman.ts'

export interface Url {
  raw?: string
  protocol?: string
  host?: string | string[]
  port?: string
  path?: string | (string | { value?: string })[]
  query?: Pair[] | null
  hash?: string
  /** The values of path parameters, such as `:id`. */
  variable?: (Pair & { id?: string })[]
}

/** The places of the characters that are in no `{{name}}`. */
function outside(text: string, test: (c: string) => boolean): number {
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith('{{', i)) {
      const end = text.indexOf('}}', i)
      if (end > 0) {
        i = end + 1
        continue
      }
    }
    if (test(text[i])) return i
  }
  return -1
}
function split(text: string, by: string): string[] {
  const at = outside(text, (c) => c === by)
  return at < 0 ? [text] : [text.slice(0, at), ...split(text.slice(at + 1), by)]
}
const cut = (text: string, by: string): [string, string | undefined] => {
  const at = outside(text, (c) => c === by)
  return at < 0 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)]
}

export interface Parts {
  /** With its colon and slashes, or empty. */
  protocol: string
  host: string
  /** With the slash that it starts with, or empty. */
  path: string
  query: string | undefined
  hash: string | undefined
}
/** Cuts a URL with variables in it. */
export function cutUrl(raw: string): Parts {
  const [beforeHash, hash] = cut(raw, '#')
  const [address, query] = cut(beforeHash, '?')
  const protocol = /^[a-z][a-z\d+.-]*:\/\//i.exec(address)?.[0] ?? ''
  const rest = address.slice(protocol.length)
  const slash = outside(rest, (c) => c === '/')
  return { protocol, host: slash < 0 ? rest : rest.slice(0, slash), path: slash < 0 ? '' : rest.slice(slash), query, hash }
}
export const readQuery = (query: string | undefined): { key: string; value: string | null }[] =>
  query === undefined
    ? []
    : split(query, '&').map((part) => {
        const [key, value] = cut(part, '=')
        return { key, value: value ?? null }
      })
/** The names of path parameters: whole parts of the path that start with a colon. */
export const pathNames = (path: string): string[] => [...new Set(split(path, '/').filter((p) => /^:[^:]/.test(p)).map((p) => p.slice(1)))]
/** Puts something in place of each path parameter. */
export const fillPath = (path: string, fill: (name: string) => string): string => split(path, '/').map((p) => (/^:[^:]/.test(p) ? fill(p.slice(1)) : p)).join('/') // prettier-ignore

/** The old and the new name of a path parameter, when that is all that changed in the path. With more changed it may be another URL, which must not get its value. */
function renamed(before: { host: string; path: string }, now: { host: string; path: string }): (string | undefined)[] {
  const [old, parts] = [split(before.path, '/'), split(now.path, '/')]
  const changed = parts.flatMap((p, i) => (p === old[i] ? [] : [i]))
  if (before.host !== now.host || old.length !== parts.length || changed.length !== 1) return []
  return [old, parts].map((all) => pathNames(all[changed[0]])[0])
}

/** Gives a URL another text, and keeps what else it has: parameters that are off, descriptions and the values of path parameters. */
export function setRaw(url: Url, raw: string): Url {
  const { protocol, host, path, query, hash } = cutUrl(raw)
  const before = url.query ?? []
  const now = readQuery(query)
  // Each parameter keeps its place in the list: those that are off stay between the same neighbours.
  const list: Pair[] = []
  const used = new Set<number>()
  let from = 0
  for (const { key, value } of now) {
    let at = before.findIndex((q, i) => !used.has(i) && i >= from && !q.disabled && (q.key ?? '') === key)
    if (at < 0) at = before.findIndex((q, i) => !used.has(i) && i >= from && !q.disabled && !now.some((n) => n.key === (q.key ?? ''))) // renamed
    if (at >= 0) {
      for (let i = from; i < at; i++) if (before[i].disabled) (list.push(before[i]), used.add(i))
      used.add(at)
      from = at + 1
    }
    const next: Pair = { ...(at < 0 ? {} : before[at]), key, value }
    if (value) delete next.secretRemoved
    list.push(next)
  }
  before.forEach((q, i) => q.disabled && !used.has(i) && list.push(q))

  const [name, port] = [host.replace(/:(\d*|\{\{[^{}]*\}\})$/, ''), /:(\d+|\{\{[^{}]*\}\})$/.exec(host)?.[1]]
  const values = (url.variable ?? []).filter(Boolean)
  const names = pathNames(path)
  const valueOf = (name: string | undefined) => values.find((v) => (v.key ?? v.id) === name)
  const [was, is] = renamed(cutUrl(url.raw ?? ''), { host, path })
  const variable = names.map((key) => {
    const old = valueOf(key) ?? (key === is && was && !names.includes(was) ? valueOf(was) : undefined)
    return old ? { ...old, key } : { key, value: '' }
  })
  const { raw: _, protocol: _p, host: _h, port: _o, path: _a, query: _q, hash: _s, variable: _v, ...others } = url
  return {
    raw,
    ...(protocol && { protocol: protocol.slice(0, -3) }),
    ...(name && { host: split(name, '.') }),
    ...(port && { port }),
    ...(path && { path: split(path.slice(1), '/') }),
    ...(list.length && { query: list }),
    ...(hash !== undefined && { hash }),
    ...(variable.length && { variable }),
    ...others,
  }
}

/** The text of a list of parameters that are on, with the `?`, or nothing. */
export function writeQuery(query: Pair[]): string {
  const on = query.filter((q) => !q.disabled)
  return on.length ? `?${on.map((q) => `${q.key ?? ''}${q.value === null || q.value === undefined ? '' : `=${q.value}`}`).join('&')}` : ''
}
/** What would end a parameter, and so can't be in one. */
export const safeKey = (key: string) => key.replace(/[&#=]/g, encodeURIComponent)
export const safeValue = (value: string) => value.replace(/[&#]/g, encodeURIComponent)

/** The text again, after its list of parameters was edited. */
export function queryChanged(url: Url): Url {
  const raw = url.raw ?? ''
  const { protocol, host, path, hash } = cutUrl(raw)
  const text = `${protocol}${host}${path}${writeQuery(url.query ?? [])}${hash === undefined ? '' : `#${hash}`}`
  return { ...setRaw({ ...url, query: [] }, text), ...(url.query?.length ? { query: url.query } : {}) }
}

/** The text of a URL that has only parts. */
export function writeUrl(url: Url): string {
  const host = [url.host ?? []].flat().join('.')
  const path = typeof url.path === 'string' ? url.path.replace(/^\//, '') : (url.path ?? []).map((p) => (typeof p === 'string' ? p : (p.value ?? ''))).join('/')
  const protocol = url.protocol ? `${url.protocol.replace(/:?\/*$/, '')}://` : ''
  return `${protocol}${host}${url.port ? `:${url.port}` : ''}${path || url.path?.length ? `/${path}` : ''}${writeQuery(url.query ?? [])}${url.hash ? `#${url.hash}` : ''}`
}
