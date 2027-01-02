import { expect, it } from 'vitest'
import { queryChanged, safeKey, safeValue, setRaw, type Url, writeUrl } from '#tools/rest/core/url.ts'
import { random } from './helpers.ts'

it('cuts a URL as Postman does, and not inside a variable', () => {
  expect(setRaw({}, 'https://{{a.b}}.example.com:8443/x/:id/{{p/q}}?a=1&b&c={{d&e}}#top')).toEqual({
    raw: 'https://{{a.b}}.example.com:8443/x/:id/{{p/q}}?a=1&b&c={{d&e}}#top',
    protocol: 'https',
    host: ['{{a.b}}', 'example', 'com'],
    port: '8443',
    path: ['x', ':id', '{{p/q}}'],
    query: [{ key: 'a', value: '1' }, { key: 'b', value: null }, { key: 'c', value: '{{d&e}}' }], // prettier-ignore
    hash: 'top',
    variable: [{ key: 'id', value: '' }],
  })
})

it('has the same text after it was cut and put together, for many URLs', () => {
  const { pick, times } = random(3)
  for (let i = 0; i < 2000; i++) {
    const part = () => times(3, () => pick(['a', '{{v}}', '%20', '.', ':', '-', 'é', '+', '{', '}'])).join('')
    const query = times(3, () => part() + pick(['', '=', `=${part()}`]))
    const raw = `${pick(['https://', 'http://', ''])}${pick(['{{base}}', 'example.com', 'localhost:8080', '{{h}}:{{p}}'])}${times(3, () => `/${part()}`).join('')}${query.length ? `?${query.join('&')}` : ''}`
    const { raw: _, ...parts } = setRaw({}, raw)
    expect(writeUrl(parts), raw).toBe(raw)
    expect(queryChanged(setRaw({}, raw)).raw, raw).toBe(raw)
  }
})

it('keeps parameters that are off, notes and path values while the text is edited', () => {
  const url: Url = { raw: 'https://a.example.com/:id?a=1&c=3', query: [{ key: 'a', value: '1', description: 'first' }, { key: 'b', value: '2', disabled: true }, { key: 'c', value: '3' }], variable: [{ key: 'id', value: '7' }] } // prettier-ignore
  const next = setRaw(url, 'https://a.example.com/:id/x?a=12&c=3&d=4')
  expect(next.query).toEqual([{ key: 'a', value: '12', description: 'first' }, { key: 'b', value: '2', disabled: true }, { key: 'c', value: '3' }, { key: 'd', value: '4' }]) // prettier-ignore
  expect(next.variable).toEqual([{ key: 'id', value: '7' }])
  expect(setRaw(next, 'https://a.example.com').query).toEqual([{ key: 'b', value: '2', disabled: true }])
  expect(setRaw(url, 'https://a.example.com/:id?ab=1&c=3').query![0]).toEqual({ key: 'ab', value: '1', description: 'first' })
})

it('has a parameter typed in the list as one parameter, whatever is in it', () => {
  const url = setRaw({}, 'https://a.example.com/')
  const query = [{ key: safeKey('a=b&c'), value: safeValue('1&2#3=4') }]
  const next = queryChanged({ ...url, query })
  expect([...new URL(next.raw!).searchParams]).toEqual([['a=b&c', '1&2#3=4']])
  expect(setRaw(next, next.raw!).query).toEqual(query)
})

it('keeps the value of a path parameter while its name is typed, and gives it to no other', () => {
  const url: Url = { raw: 'https://a.example.com/cases/:caseID/:b', variable: [{ key: 'caseID', value: 'C-1', description: 'd' }] }
  const after = (...raws: string[]) => raws.reduce((u, raw) => setRaw(u, `https://a.example.com${raw}`), url).variable
  const [is, b] = [(key: string) => ({ key, value: 'C-1', description: 'd' }), { key: 'b', value: '' }]
  expect(after('/cases/:caseI/:b')).toEqual([is('caseI'), b])
  expect(after('/cases/:caseI/:b', '/cases/:case/:b', '/cases/:caseId/:b')).toEqual([is('caseId'), b])
  // Another parameter, or what may be another URL, starts empty.
  expect(after('/:x/cases/:caseID/:b')).toEqual([{ key: 'x', value: '' }, is('caseID'), b])
  expect(after('/cases/:caseID/:c')).toEqual([is('caseID'), { key: 'c', value: '' }])
  expect(after('/users/:name/:b')).toEqual([{ key: 'name', value: '' }, b])
  expect(setRaw(url, 'https://b.example.com/cases/:x/:b').variable).toEqual([{ key: 'x', value: '' }, b])
  const twice: Url = { raw: 'https://a.example.com/:id/:id', variable: [{ key: 'id', value: '7' }] }
  expect(setRaw(twice, 'https://a.example.com/:id/:i').variable).toEqual([{ key: 'id', value: '7' }, { key: 'i', value: '' }])
})
