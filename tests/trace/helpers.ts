import { Indexer } from '#tools/trace/core/indexer.ts'

export type Fields = Record<string, string | number>
let seq = 0
export const ev = (type: string, name: string, fields: Fields = {}, attrs = '', extra = '') =>
  `<TraceEvent ${attrs}><Sequence>${seq++}</Sequence><EventType>${type}</EventType><EventName>${name}</EventName>` +
  Object.entries({ Interaction: 1, RequestorID: 'H1', ...fields }).map(([k, v]) => `<${k}>${v}</${k}>`).join('') + // prettier-ignore
  `${extra}</TraceEvent>`

export const step = (kind: 'Begin' | 'End', n: string | number, fields: Fields = {}) =>
  ev(`Step ${kind}`, `Step ${kind}`, { StepNumber: n, ...fields })

export function index(xml: string | string[], chunk = Infinity) {
  const bytes = new TextEncoder().encode(typeof xml === 'string' ? xml : `<tracelog>${xml.join('')}</tracelog>`)
  const ix = new Indexer('utf-8')
  if (chunk === Infinity) ix.push(bytes)
  else for (let i = 0; i < bytes.length; i += chunk) ix.push(bytes.slice(i, i + chunk))
  const t = ix.finish()
  const get = (k: keyof typeof t.text, i: number) => t.strings[t.text[k][i]]
  return { t, get, bytes }
}
