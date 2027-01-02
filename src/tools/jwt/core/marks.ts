/** The pasted text cut into the parts of the token that is shown, to colour them. */
import { type Candidate, isEncrypted } from './find.ts'

export type PartName = 'header' | 'payload' | 'signature'
export interface Mark {
  text: string
  /** Null for what is not one of the three: the dots, the text around the token, and what is not decoded. */
  part: PartName | null
}

/** All of the text, in its order, so that it can be drawn in place of it. */
export function marksOf(text: string, token: Candidate | undefined): Mark[] {
  if (!token) return text ? [{ text, part: null }] : []
  const names: (PartName | null)[] = isEncrypted(token.raw.split('.')) ? ['header'] : ['header', 'payload', 'signature']
  const out: Mark[] = []
  const add = (from: number, to: number, part: PartName | null) => to > from && out.push({ text: text.slice(from, to), part })
  add(0, token.at, null)
  let from = token.at
  let dots = 0
  let at = token.at
  // Line breaks inside the token are in the text, but not in `raw`.
  for (let read = 0; read < token.raw.length; at++) {
    if (text[at] !== token.raw[read]) continue
    read++
    if (text[at] !== '.') continue
    add(from, at, names[dots++] ?? null)
    add(at, at + 1, null)
    from = at + 1
  }
  add(from, at, names[dots] ?? null)
  add(at, text.length, null)
  return out
}
