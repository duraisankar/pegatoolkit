/** What the names in a token mean, and when it is valid. */
import type { Member } from './token.ts'

/** From RFC 7519, OpenID Connect, RFC 8693 and 9068, and those that Microsoft Entra ID adds. */
const CLAIMS = new Map([
  ['iss', 'Issuer: who made the token'],
  ['sub', 'Subject: whom it is about, such as a user or client'],
  ['aud', 'Audience: who may accept it'],
  ['exp', 'Expires: not accepted from then on'],
  ['nbf', 'Not before: not accepted until then'],
  ['iat', 'Issued at'],
  ['jti', 'Id of the token'],
  ['auth_time', 'When the user signed in'],
  ['updated_at', 'When the details of the user last changed'],
  ['nonce', 'Ties the token to the sign-in that asked for it'],
  ['azp', 'Authorized party: the client it was issued to'],
  ['client_id', 'The client that asked for it'],
  ['scope', 'What it gives access to'],
  ['scp', 'What it gives access to (Microsoft)'],
  ['roles', 'Roles of the user or client'],
  ['groups', 'Groups of the user'],
  ['acr', 'How strong the sign-in was'],
  ['amr', 'How the user signed in'],
  ['sid', 'Session id'],
  ['at_hash', 'Hash of the access token that came with it'],
  ['c_hash', 'Hash of the code that came with it'],
  ['act', 'Who acts for the subject'],
  ['cnf', 'The key that the sender must prove to have'],
  ['name', 'Full name'],
  ['given_name', 'First name'],
  ['family_name', 'Last name'],
  ['preferred_username', 'User name to show'],
  ['email', 'Email address'],
  ['email_verified', 'Whether the email address was checked'],
  ['tid', 'Tenant id (Microsoft)'],
  ['oid', 'Object id of the user or app (Microsoft)'],
  ['upn', 'User principal name (Microsoft)'],
  ['appid', 'The client that asked for it (Microsoft)'],
])
/** From RFC 7515, 7516 and 7518. */
const HEADERS = new Map([
  ['alg', 'Algorithm'],
  ['typ', 'Type of the token'],
  ['cty', 'Type of what is in it'],
  ['kid', 'Id of the key'],
  ['jku', 'Address of the key set'],
  ['jwk', 'The public key'],
  ['x5u', 'Address of the certificate'],
  ['x5c', 'The certificate, and those that vouch for it'],
  ['x5t', 'SHA-1 fingerprint of the certificate'],
  ['x5t#S256', 'SHA-256 fingerprint of the certificate'],
  ['crit', 'Names that a program must know to accept it'],
  ['enc', 'How the contents are encrypted'],
  ['zip', 'How the contents are compressed'],
  ['epk', 'Public key made for this token'],
])
export const meaningOf = (name: string, part: 'header' | 'payload') => (part === 'header' ? HEADERS : CLAIMS).get(name) ?? ''

const TIMES = new Set(['exp', 'nbf', 'iat', 'auth_time', 'updated_at'])
/** The year 5138. Times in milliseconds are above it, those in seconds below. */
const TOO_LATE = 1e11

export interface Time {
  /** Null when it is not a time that can be trusted. */
  ms: number | null
  problem: string
}
/** The time that a claim holds, or null when it is not one that holds a time. */
export function timeOf({ name, raw }: Member): Time | null {
  if (!TIMES.has(name)) return null
  const no = (problem: string): Time => ({ ms: null, problem })
  if (raw.startsWith('"')) return no('This is a text. A JWT needs a number here, without quotes.')
  if (!/^-?\d/.test(raw)) return no('This is not a number. A JWT needs the seconds since 1970 here.')
  const seconds = Number(raw)
  if (seconds >= TOO_LATE) return no('This looks like milliseconds. A JWT needs seconds, and read as seconds this is after the year 5000.')
  if (seconds < 0) return no('This is before 1970.')
  return { ms: seconds * 1000, problem: '' }
}

export type Validity =
  | { is: 'expired' | 'early' | 'good'; ms: number }
  /** It has no time at which it ends. */
  | { is: 'endless' }
  | { is: 'unclear'; names: string[] }

/** Whether the token is valid at a time, by its own claims. */
export function validity(members: Member[], now: number): Validity {
  const limits = members.filter((m) => m.name === 'exp' || m.name === 'nbf').map((m) => ({ name: m.name, ms: timeOf(m)!.ms })) // prettier-ignore
  const unclear = limits.filter((l, i) => l.ms === null || limits.findIndex((o) => o.name === l.name) !== i).map((l) => l.name)
  if (unclear.length) return { is: 'unclear', names: [...new Set(unclear)] }
  const exp = limits.find((l) => l.name === 'exp')?.ms ?? null
  const nbf = limits.find((l) => l.name === 'nbf')?.ms ?? null
  if (exp !== null && now >= exp) return { is: 'expired', ms: exp }
  if (nbf !== null && now < nbf) return { is: 'early', ms: nbf }
  return exp === null ? { is: 'endless' } : { is: 'good', ms: exp }
}

/** How long something takes, in its two largest units, rounded down. */
export function span(ms: number): string {
  const s = Math.floor(Math.abs(ms) / 1000)
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  const two = (a: string, n: number, b: string) => (n ? `${a} ${n} ${b}` : a)
  if (d) return two(`${d.toLocaleString('en')} ${d === 1 ? 'day' : 'days'}`, h, 'h')
  if (h) return two(`${h} h`, m, 'min')
  if (m) return two(`${m} min`, s % 60, 's')
  return `${s} s`
}
export const ago = (ms: number, now: number) => (ms <= now ? `${span(now - ms)} ago` : `in ${span(ms - now)}`)

/** A time to read, such as "2 Jan 2027, 14:03:22 GMT+1". Without a zone it is that of the computer. */
export const dateOf = (ms: number, timeZone?: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone, timeZoneName: 'short' }).format(ms)
