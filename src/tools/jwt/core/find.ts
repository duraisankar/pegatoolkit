/** Finds the tokens in a text that someone pasted: a token by itself, a header, the response of a token endpoint or a line of a log. */
import { decode } from './base64.ts'

/** More is no token, and would slow the page. */
export const MOST = 1_000_000
const MOST_TOKENS = 100

export interface Candidate {
  /** The token itself, without what is around it. */
  raw: string
  /** Where it starts in the text. */
  at: number
  /** What the text calls it, such as `id_token`, or an empty text. */
  name: string
}
export interface Found {
  tokens: Candidate[]
  /** Why there is none. Empty when there is no text either. */
  why: string
  /** What was left out to get there. */
  notes: string[]
}

/** The object that a part holds, or null. Only to recognize a token: what is shown never comes from here. */
function objectIn(part: string | undefined): Record<string, unknown> | null {
  if (!part) return null
  try {
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(part).bytes))
    return typeof value === 'object' && value && !Array.isArray(value) ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}
/** One readable part is enough, as the other can be damaged. */
const isToken = (parts: string[]) => parts.length > 1 && (objectIn(parts[0]) !== null || objectIn(parts[1]) !== null)
export const isEncrypted = (parts: string[]) => parts.length === 5 && Object.hasOwn(objectIn(parts[0]) ?? {}, 'enc')

/** A token that is all of the text, which may be broken into lines. */
function whole(text: string): Found | null {
  const bare = text.replace(/^(?:authorization\s*[:=]\s*)?(?:(?:bearer|dpop|jwt)\s+)?/i, '').replace(/^(["'`])([^]*)\1$/, '$2')
  const raw = bare.split(/[\r\n]+/).map((line) => line.trim()).join('') // prettier-ignore
  if (!/^[\w+/=-]*(?:\.[\w+/=-]*)+$/.test(raw)) return null
  const parts = raw.split('.')
  if (!isToken(parts)) return null
  // Signs of plain Base64 that only join something to the front, as in `token=eyJ`.
  if (!objectIn(parts[0]) && objectIn(parts[0].split(/[+/=]/).at(-1))) return null
  const broken = raw !== bare.trim()
  // Several lines can also be several tokens, or a token and something else.
  if (broken && parts.length !== 3 && !isEncrypted(parts)) return null
  if (!broken && parts.length > 3 && parts.at(-1) === '') return null
  const notes = broken ? ['The line breaks in the token were left out. If the last lines are not a part of it, remove them.'] : []
  return { tokens: [{ raw, at: text.lastIndexOf(bare) + bare.search(/\S/), name: '' }], why: '', notes }
}

export function find(text: string): Found {
  const given = text.trim()
  const none = (why: string): Found => ({ tokens: [], why, notes: [] })
  if (!given) return none('')
  if (given.length > MOST) return none('This is more than 1 MB of text. Paste only the part that has the token.')
  const start = text.length - text.trimStart().length
  const all = whole(given)
  if (all) return { ...all, tokens: all.tokens.map((t) => ({ ...t, at: start + t.at })) }

  const tokens = new Map<string, Candidate>()
  let dotted = false
  let more = false
  for (const m of given.matchAll(/[\w.-]+/g)) {
    const dots = /^\.*/.exec(m[0])![0].length
    const parts = m[0].slice(dots).split('.')
    if (parts.length < 2) continue
    // The end of a sentence, or the dots of a log that cut it off.
    while (parts.length > 3 && parts.at(-1) === '') parts.pop()
    dotted ||= parts.length === 3
    if (!isToken(parts)) continue
    const raw = parts.join('.')
    if (tokens.has(raw)) continue
    if (tokens.size === MOST_TOKENS) {
      more = true
      break
    }
    const before = given.slice(Math.max(0, m.index - 80), m.index)
    tokens.set(raw, { raw, at: start + m.index + dots, name: /([a-z_][\w-]*)\\*["']?\s*[:=]\s*\\*["']?(?:bearer\s+)?$/i.exec(before)?.[1] ?? '' })
  }
  if (tokens.size) {
    const notes = ['Only the token is read, not the text around it.']
    if (more) notes.push(`Only the first ${MOST_TOKENS} tokens are listed.`)
    return { tokens: [...tokens.values()], why: '', notes }
  }
  if (dotted) return none('This has dots like a JWT, but what is between them does not decode to JSON. A part of the token may be missing.')
  if (/^(?:bearer\s+)?\S+$/i.test(given)) return none('This is not a JWT, which has three parts with dots between them. Many access tokens are only a reference, and only the server that issued them knows what they stand for.')
  return none('There is no JWT in this text. A JWT has three parts with dots between them, and starts with eyJ.')
}
