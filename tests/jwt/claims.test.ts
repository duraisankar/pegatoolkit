import { expect, it } from 'vitest'
import { ago, dateOf, meaningOf, span, timeOf, validity } from '#tools/jwt/core/claims.ts'
import { membersOf } from '#tools/jwt/core/token.ts'

const at = (json: string, seconds: number) => validity(membersOf(json), seconds * 1000)

it('is valid from nbf up to, but not at, exp', () => {
  const json = '{"nbf":1000,"exp":2000}'
  expect([999, 999.999, 1000, 1999.999, 2000, 2001].map((s) => at(json, s).is)).toEqual(['early', 'early', 'good', 'good', 'expired', 'expired'])
})
it('says expired when a token is both expired and not valid yet', () => {
  expect(at('{"nbf":3000,"exp":1000}', 2000)).toEqual({ is: 'expired', ms: 1_000_000 })
})
it('says when there is no end', () => {
  expect(at('{"sub":"ann"}', 1).is).toBe('endless')
  expect(at('{"nbf":1000}', 1).is).toBe('early')
})
it('decides nothing from a time that programs read in different ways', () => {
  for (const exp of ['"2000"', '2000000000000', 'null', '[2000]', '-5', '1e400']) expect(at(`{"exp":${exp}}`, 1), exp).toEqual({ is: 'unclear', names: ['exp'] })
  expect(at('{"exp":5,"exp":2000}', 1)).toEqual({ is: 'unclear', names: ['exp'] })
  expect(at('{"exp":2000,"nbf":"1"}', 1)).toEqual({ is: 'unclear', names: ['nbf'] })
})
it('reads seconds, also with a fraction, and only from claims that hold a time', () => {
  expect(timeOf({ name: 'iat', raw: '1700000000.5' })).toEqual({ ms: 1_700_000_000_500, problem: '' })
  expect(timeOf({ name: 'iat', raw: '1.7e9' })!.ms).toBe(1_700_000_000_000)
  expect(timeOf({ name: 'iat', raw: '1700000000000' })!.problem).toMatch(/milliseconds/)
  expect(timeOf({ name: 'id', raw: '1700000000' })).toBeNull()
})
it('writes times and how long they are away', () => {
  expect(dateOf(1_700_000_000_000, 'UTC')).toBe('14 Nov 2023, 22:13:20 UTC')
  expect(dateOf(1_700_000_000_000, 'Asia/Kolkata')).toBe('15 Nov 2023, 03:43:20 GMT+5:30')
  const [s, m, h, d] = [1000, 60_000, 3_600_000, 86_400_000]
  expect([0, 59.9 * s, m, 61 * s, h, h + 59 * s, h + 5 * m, d, 2 * d + 3 * h, 1234 * d].map(span)).toEqual(['0 s', '59 s', '1 min', '1 min 1 s', '1 h', '1 h', '1 h 5 min', '1 day', '2 days 3 h', '1,234 days'])
  expect([ago(0, 5000), ago(5000, 0)]).toEqual(['5 s ago', 'in 5 s'])
})
it('explains only the names it knows', () => {
  expect(meaningOf('iss', 'payload')).toMatch(/Issuer/)
  for (const name of ['constructor', '__proto__', 'my_claim', 'alg']) expect(meaningOf(name, 'payload')).toBe('')
})
