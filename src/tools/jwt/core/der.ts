/** Finds the public key in a certificate. The browser reads only bare keys. */
import type { Bytes } from './base64.ts'

const [INTEGER, OID, SEQUENCE, VERSION] = [0x02, 0x06, 0x30, 0xa0]

interface Item {
  tag: number
  start: number
  /** Where its contents start and end. */
  from: number
  to: number
}
function itemAt(b: Bytes, start: number): Item {
  let from = start + 2
  let length = b[start + 1]
  if (length > 0x84 || length === 0x80) throw new RangeError('length')
  if (length > 0x80) {
    const bytes = length & 0x7f
    length = 0
    for (let i = 0; i < bytes; i++) length = length * 256 + b[from++]
  }
  if (!(from + length <= b.length)) throw new RangeError('end')
  return { tag: b[start], start, from, to: from + length }
}
function itemsIn(b: Bytes, { from, to }: Item): Item[] {
  const out: Item[] = []
  for (let at = from; at < to; at = out.at(-1)!.to) out.push(itemAt(b, at))
  return out
}

export type Kind = 'key' | 'certificate' | 'rsa' | 'other'
/** The key as SubjectPublicKeyInfo, which the browser reads, and what it came from. `rsa` is a key in the older form of PKCS #1. */
export function publicKeyIn(b: Bytes): { kind: Kind; key: Bytes } {
  const other = { kind: 'other' as const, key: b }
  try {
    const all = itemAt(b, 0)
    if (all.tag !== SEQUENCE) return other
    const [first] = itemsIn(b, all)
    if (first?.tag === INTEGER) return { kind: 'rsa', key: b }
    if (first?.tag !== SEQUENCE) return other
    const inner = itemsIn(b, first)
    if (inner[0]?.tag === OID) return { kind: 'key', key: b }
    // Version (left out in the oldest ones), serial number, algorithm, issuer, dates, subject, key.
    const key = inner[inner[0]?.tag === VERSION ? 6 : 5]
    return key?.tag === SEQUENCE ? { kind: 'certificate', key: b.slice(key.start, key.to) } : other
  } catch (e) {
    if (e instanceof RangeError) return other
    throw e
  }
}
