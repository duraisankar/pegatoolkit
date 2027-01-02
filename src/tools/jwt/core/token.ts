/** What is in a token, as it is written there. */
import { TOKEN } from '#shared/core/json.ts'
import { type Bytes, decode as decodeBase64 } from './base64.ts'
import { isEncrypted } from './find.ts'

/** A name at the top of the header or payload, with its value as it is written. */
export interface Member {
  name: string
  /** A list or object is without the space between its values. */
  raw: string
}
export interface Section {
  text: string
  /** Null when it is not a JSON object. Names can be there more than once. */
  members: Member[] | null
  /** What is wrong with it, in sentences. */
  problems: string[]
}
export interface Token {
  /** Header and payload as they are in the token, which is what is signed. */
  signed: string
  header: Section
  /** Null when it is encrypted. */
  payload: Section | null
  signature: Bytes
  /** How it is signed, or null when the header does not say. */
  alg: string | null
  kid: string | null
  /** What is wrong with the token as a whole, in sentences. */
  problems: string[]
}

/** The names and values of a JSON object. A parser would round long numbers, and keep only the last of repeated names. */
export function membersOf(json: string): Member[] {
  const out: Member[] = []
  const tokens = json.match(TOKEN)!
  let depth = 0
  let from = 0
  tokens.forEach((token, i) => {
    if (token === '{' || token === '[') depth++
    else if (token === '}' || token === ']') depth--
    else if (token === ':' && depth === 1) from = i + 1
    if (from && ((token === ',' && depth === 1) || depth === 0)) out.push({ name: JSON.parse(tokens[from - 2]), raw: tokens.slice(from, i).join('') })
  })
  return out
}

/** A text that the value holds, or null when it is no text. */
function textIn(section: Section, name: string): string | null {
  const raw = section.members?.findLast((m) => m.name === name)?.raw
  return raw?.startsWith('"') ? JSON.parse(raw) : null
}

function sectionOf(part: string, what: string): Section {
  const { bytes, problem } = decodeBase64(part)
  const problems = problem ? [`The ${what} ${problem}`] : []
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
    problems.push(`The ${what} is not all text in UTF-8. What can't be read is shown as �.`)
  }
  let members: Member[] | null = null
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value === 'object' && value && !Array.isArray(value)) members = membersOf(text)
    else problems.push(`The ${what} is JSON, but not an object with names and values.`)
  } catch {
    problems.push(`The ${what} is ${part ? 'not valid JSON, so it is shown as it is' : 'empty'}.`)
  }
  const names = members?.map((m) => m.name) ?? []
  const repeated = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))]
  if (repeated.length) problems.push(`The ${what} has ${repeated.join(', ')} more than once. Programs differ in which one they use.`)
  return { text, members, problems }
}

export const isNone = (alg: string | null) => alg?.toLowerCase() === 'none'

/** Reads one token that `find` gave. */
export function read(raw: string): Token {
  const parts = raw.split('.')
  const encrypted = isEncrypted(parts)
  const header = sectionOf(parts[0], 'header')
  const alg = textIn(header, 'alg')
  const signature = encrypted ? null : decodeBase64(parts[2] ?? '')
  const problems: string[] = []
  if (header.members && alg === null) problems.push('The header does not say how the token is signed: it has no alg with a text.')
  if (!encrypted) {
    if (parts.length === 2) problems.push('The signature is missing: a JWT has three parts, and this has two. It was probably cut off.')
    else if (parts.length > 3) problems.push(`A JWT has three parts, or five when it is encrypted. This has ${parts.length}, and only the first three are read.`)
    else if (isNone(alg) && parts[2]) problems.push('The header says that the token is not signed, but it has a signature.')
    else if (!isNone(alg) && !parts[2]) problems.push('The signature is empty.')
    if (signature!.problem) problems.push(`The signature ${signature!.problem}`)
  }
  const crit = header.members?.find((m) => m.name === 'crit')
  if (crit) problems.push(`The header has crit: a program must refuse the token unless it knows ${crit.raw}. This page does not check that.`)
  return {
    signed: `${parts[0]}.${parts[1]}`,
    header,
    payload: encrypted ? null : sectionOf(parts[1], 'payload'),
    signature: signature?.bytes ?? new Uint8Array(),
    alg,
    kid: textIn(header, 'kid'),
    problems,
  }
}
