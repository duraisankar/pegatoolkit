import { expect, it } from 'vitest'
import { membersOf, read } from '#tools/jwt/core/token.ts'
import { b64, random, tokenOf } from './helpers.ts'

it('shows names and values as they are written, whatever is in them', () => {
  const { next, pick, upTo } = random(11)
  const space = () => pick(['', '', ' ', '\n\t', '\r\n  '])
  const text = () => JSON.stringify(Array.from({ length: upTo(6) }, () => pick(['a', ' ', '"', '\\', '{', '}', '[', ']', ':', ',', '\n', 'é', '😀', '\u2028'])).join(''))
  /** A value with and without the space between what is in it. */
  const value = (depth: number): [string, string] => {
    const kind = depth > 3 ? 'text' : pick(['text', 'number', 'list', 'object'])
    if (kind === 'number') return ((n) => [n, n])(pick(['0', '-1.50', '1e30', '12345678901234567890', '1.0', 'true', 'null', '"\\u00e9\\/"']))
    if (kind === 'text') return ((t) => [t, t])(text())
    const items = Array.from({ length: upTo(3) }, () => {
      const [name, [spaced, tight]] = [kind === 'object' ? `${text()}:` : '', value(depth + 1)]
      return [name + space() + spaced + space(), name + tight]
    })
    const [open, close] = kind === 'list' ? '[]' : '{}'
    return [open + space() + items.map((i) => i[0]).join(`,${space()}`) + close, open + items.map((i) => i[1]).join(',') + close]
  }
  for (let i = 0; i < 2000; i++) {
    const members = Array.from({ length: upTo(5) }, () => ({ name: next() < 0.2 ? '"again"' : text(), value: value(0) }))
    const json = `${space()}{${space()}${members.map((m) => `${m.name}${space()}:${space()}${m.value[0]}${space()}`).join(`,${space()}`)}}${space()}`
    const expected = members.map((m) => ({ name: JSON.parse(m.name), raw: m.value[1] }))
    expect(membersOf(json), json).toEqual(expected)
    const { payload } = read(tokenOf(json))
    expect(payload!.text).toBe(json)
    expect(payload!.members).toEqual(expected)
  }
})
it('reads a token that is right without a complaint', () => {
  const token = read(tokenOf('{"sub":"ann"}', '{"alg":"HS256","kid":"one"}'))
  expect(token).toMatchObject({ alg: 'HS256', kid: 'one', problems: [], header: { problems: [] }, payload: { problems: [], text: '{"sub":"ann"}' } })
  expect(token.signature).toHaveLength(32)
})
it('says when a name is there more than once', () => {
  expect(read(tokenOf('{"exp":1,"exp":2,"a":3}')).payload!.problems).toEqual(['The payload has exp more than once. Programs differ in which one they use.'])
})
it('shows what can be read of a payload that was cut off', () => {
  const payload = b64('{"sub":"ann","name":"Ann"}')
  for (let length = 1; length < payload.length; length++) {
    const { payload: read_, problems } = read(`${b64('{"alg":"HS256"}')}.${payload.slice(0, length)}`)
    expect('{"sub":"ann","name":"Ann"}'.startsWith(read_!.text)).toBe(true)
    expect(read_!.text).toHaveLength(Math.floor((length * 3) / 4))
    expect(read_!.members).toBeNull()
    expect(read_!.problems.at(-1)).toMatch(/not valid JSON/)
    expect(problems.join()).toMatch(/signature is missing/)
  }
})
it('reads plain Base64, and says that a JWT needs Base64url', () => {
  const json = '{"a":"??>>~~"}'
  const plain = Buffer.from(json).toString('base64')
  expect(plain).toMatch(/[+/=]/)
  const { payload } = read(`${b64('{"alg":"HS256"}')}.${plain}.${b64('x')}`)
  expect(payload!.text).toBe(json)
  expect(payload!.problems[0]).toMatch(/plain Base64/)
})
it('says when the last character could be another one', () => {
  const [h, p, s] = tokenOf('{}').split('.')
  const other = s.slice(0, -1) + String.fromCharCode(s.charCodeAt(s.length - 1) + 1)
  expect(Buffer.from(other, 'base64url')).toEqual(Buffer.from(s, 'base64url'))
  expect(read(`${h}.${p}.${other}`).problems.join()).toMatch(/last character that is not quite right/)
})
it('keeps text that is not JSON or not UTF-8, and says so', () => {
  expect(read(tokenOf('hello')).payload).toMatchObject({ text: 'hello', members: null })
  expect(read(tokenOf('["a"]')).payload!.problems[0]).toMatch(/not an object/)
  const { payload } = read(`${b64('{"alg":"HS256"}')}.${b64(Uint8Array.of(123, 255, 125))}.`)
  expect(payload!.text).toBe('{�}')
  expect(payload!.problems[0]).toMatch(/UTF-8/)
})
it('says what is wrong with the token as a whole', () => {
  const problem = (header: string, end: string) => read(`${b64(header)}.${b64('{}')}${end}`).problems.join(' ')
  expect(problem('{"alg":"none"}', '.')).toBe('')
  expect(problem('{"alg":"none"}', '.abcd')).toMatch(/but it has a signature/)
  expect(problem('{"alg":"RS256"}', '.')).toMatch(/signature is empty/)
  expect(problem('{"typ":"JWT"}', '.abcd')).toMatch(/no alg/)
  expect(problem('{"alg":5}', '.abcd')).toMatch(/no alg/)
  expect(problem('{"alg":"HS256"}', '.abcd.abcd')).toMatch(/This has 4/)
  expect(problem('{"alg":"HS256","crit":["exp"]}', '.abcd')).toMatch(/\["exp"\]/)
})
it('reads only the header of an encrypted token', () => {
  const token = read(`${b64('{"alg":"dir","enc":"A256GCM"}')}..${b64('iv')}.${b64('text')}.${b64('tag')}`)
  expect(token).toMatchObject({ payload: null, alg: 'dir', problems: [] })
})
