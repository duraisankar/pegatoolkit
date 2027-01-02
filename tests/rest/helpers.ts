import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Collection, Node, Pair, Request } from '#tools/rest/core/postman.ts'
import { type Files, prepare, type Prepared } from '#tools/rest/core/prepare.ts'
import { lookupIn } from '#tools/rest/core/variables.ts'

/** The same values each run. */
export function random(seed: number) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return { next, pick: <T>(from: T[]) => from[Math.floor(next() * from.length)], times: <T>(most: number, make: () => T) => Array.from({ length: Math.floor(next() * (most + 1)) }, make) }
}

export const collection = (item: Node[], more: Partial<Collection> = {}): Collection => ({ info: { name: 'Cases' }, item, ...more })
export const vars = (values: Record<string, string>): Pair[] => Object.entries(values).map(([key, value]) => ({ key, value }))
/** What is made of one request in a collection. */
export function prepared(request: Request, { values = {}, files = () => undefined, folder = {}, root = {} }: { values?: Record<string, string>; files?: Files; folder?: Partial<Node>; root?: Partial<Collection> } = {}) {
  const node: Node = { name: 'Get a case', request }
  const inside: Node = { name: 'Folder', item: [node], ...folder }
  const all = collection([inside], root)
  return prepare([all, inside, node], lookupIn({ name: 'Test', values: vars(values) }, all, null), files)
}

export interface Received {
  method: string
  path: string
  /** As they came, name and value by turns. */
  raw: string[]
  headers: Record<string, string | string[] | undefined>
  body: Buffer
}
/** A server that keeps what it is sent. */
export async function listen(): Promise<{ url: string; last: () => Received; server: Server }> {
  let last: Received
  const server = createServer((req, res) => {
    const parts: Buffer[] = []
    req.on('data', (c) => parts.push(c))
    req.on('end', () => {
      last = { method: req.method!, path: req.url!, raw: req.rawHeaders, headers: req.headers, body: Buffer.concat(parts) }
      res.end('{}')
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, last: () => last, server }
}

/** Sends it as ui/send.ts does. */
export async function sendIt({ method, url, headers, content }: Prepared) {
  let body: BodyInit | null = null
  if (content?.is === 'text') body = content.text
  else if (content?.is === 'file') body = content.file
  else if (content) {
    body = new FormData()
    for (const p of content.parts) 'text' in p ? body.append(p.name, p.text) : body.append(p.name, p.file)
  }
  await (await fetch(url, { method, headers, body })).arrayBuffer()
}
/** The fields of a form as a server reads them. */
export const fieldsOf = (r: Received) => new Response(new Uint8Array(r.body), { headers: { 'content-type': String(r.headers['content-type']) } }).formData()
