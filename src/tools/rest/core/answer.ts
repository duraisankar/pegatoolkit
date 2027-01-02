/** What a server answered, as text to read. */
import { layOut, type Part } from '#shared/core/json.ts'

export interface Answer {
  status: number
  statusText: string
  /** Where it came from in the end, which a redirect may have changed. */
  url: string
  redirected: boolean
  headers: [name: string, value: string][]
  body: Blob
  /** From sending to the last byte. */
  ms: number
}

/** Shown at most, as more would slow the page. */
export const SHOWN = 500_000
/** JSON up to this many characters is laid out. */
const LAID = 4_000_000

export interface Shown {
  /** Null when it is not text. */
  parts: Part[] | null
  text: string
  /** Whether it is JSON that could be laid out. */
  json: boolean
  /** All its characters, when only the first SHOWN are shown, or 0. */
  cutFrom: number
}

const typeOf = (answer: Answer) => answer.headers.find(([n]) => n.toLowerCase() === 'content-type')?.[1] ?? ''
/** The body as text in the encoding that it says it has, else UTF-8. Null when it isn't that. */
export async function readAnswer(answer: Answer): Promise<string | null> {
  const type = typeOf(answer)
  if (/^(image\/(?!svg)|audio\/|video\/|font\/)|^application\/(pdf|zip|gzip|octet-stream)/i.test(type)) return null
  const bytes = await answer.body.arrayBuffer()
  const label = /charset\s*=\s*"?([^\s;"]+)/i.exec(type)?.[1] ?? 'utf-8'
  const decode = (name: string) => new TextDecoder(name, { fatal: true }).decode(bytes)
  try {
    return decode(label)
  } catch {
    // An encoding that the browser does not know, or that the text does not have.
  }
  try {
    return decode('utf-8')
  } catch {
    return null
  }
}

export function show(text: string | null, laidOut: boolean): Shown {
  if (text === null) return { parts: null, text: '', json: false, cutFrom: 0 }
  const laid = text.length <= LAID && /^\s*[{[]/.test(text) ? layOut(text) : null
  const parts: Part[] = laid && laidOut ? laid.parts : [{ kind: 'rest', text }]
  const length = parts.reduce((sum, p) => sum + p.text.length, 0)
  if (length <= SHOWN) return { parts, text, json: laid !== null, cutFrom: 0 }
  const some: Part[] = []
  let left = SHOWN
  for (const p of parts) {
    if (left <= 0) break
    some.push({ ...p, text: p.text.slice(0, left) })
    left -= p.text.length
  }
  return { parts: some, text, json: laid !== null, cutFrom: length }
}

const ENDINGS: [RegExp, string][] = [[/json/, 'json'], [/xml/, 'xml'], [/html/, 'html'], [/csv/, 'csv'], [/pdf/, 'pdf'], [/zip/, 'zip'], [/png/, 'png'], [/jpe?g/, 'jpg'], [/gif/, 'gif'], [/^text\//, 'txt']] // prettier-ignore
/** A name for the saved body: the end of its address, with an ending for its type. */
export function fileName(answer: Answer): string {
  const last = decodeURIComponentSafely(new URL(answer.url).pathname.split('/').filter(Boolean).at(-1) ?? '').replace(/[\\/:*?"<>|\0-\x1f]/g, '_')
  if (/\.[a-z\d]{1,5}$/i.test(last)) return last
  return `${last || 'response'}.${ENDINGS.find(([type]) => type.test(typeOf(answer).toLowerCase()))?.[1] ?? 'bin'}`
}
function decodeURIComponentSafely(text: string) {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
