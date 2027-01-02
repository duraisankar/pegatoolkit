/** Node's own Base64 and signatures, so that the tests do not rely on the code they check. */
import { createHmac } from 'node:crypto'

export const b64 = (text: string | Uint8Array) => Buffer.from(text as string).toString('base64url')
export const SECRET = 'a-secret-for-the-tests-of-32-bytes-or-more'

/** A token of two texts, signed with HS256. */
export function tokenOf(payload: string, header = '{"alg":"HS256","typ":"JWT"}', secret = SECRET) {
  const signed = `${b64(header)}.${b64(payload)}`
  return `${signed}.${createHmac('sha256', secret).update(signed).digest('base64url')}`
}

/** The same numbers each run, from 0 to 1. */
export function random(seed: number) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return { next, pick: <T>(from: readonly T[]) => from[Math.floor(next() * from.length)], upTo: (n: number) => Math.floor(next() * (n + 1)) }
}
