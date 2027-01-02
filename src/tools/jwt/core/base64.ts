/** Base64url, as a JWT has it. */
export type Bytes = Uint8Array<ArrayBuffer>

const bytesOf = (base64: string): Bytes => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
export const encode = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') // prettier-ignore

export interface Decoded {
  bytes: Bytes
  /** Ends a sentence that starts with the name of the part. Empty when nothing is wrong. */
  problem: string
  /** Whether bytes are missing, and not only written in a way that strict programs refuse. */
  broken: boolean
}
/** Reads what can be read. */
export function decode(text: string): Decoded {
  const bare = text.replace(/=+$/, '')
  const standard = bare.replace(/-/g, '+').replace(/_/g, '/')
  if (!/^[A-Za-z\d+/]*$/.test(standard)) return { bytes: new Uint8Array(), problem: 'is not Base64url.', broken: true }
  if (standard.length % 4 === 1) return { bytes: bytesOf(standard.slice(0, -1)), problem: 'is not complete: a character is missing or too many, so it was probably cut off.', broken: true }
  const bytes = bytesOf(standard)
  if (bare !== text || /[+/]/.test(text)) return { bytes, problem: 'is written in plain Base64, with +, / or =. A JWT needs Base64url, so most programs refuse it.', broken: false }
  if (encode(bytes) !== text) return { bytes, problem: 'has a last character that is not quite right. It is read as if it were, but strict programs refuse it.', broken: false }
  return { bytes, problem: '', broken: false }
}
