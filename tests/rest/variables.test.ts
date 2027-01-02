import { expect, it } from 'vitest'
import type { Environment } from '#tools/rest/core/postman.ts'
import { lookupIn, Resolver } from '#tools/rest/core/variables.ts'
import { collection, vars } from './helpers.ts'

const environment = (values: Record<string, string>): Environment => ({ name: 'Dev', values: vars(values) })
const fill = (text: string, values: Record<string, string>) => {
  const r = new Resolver(lookupIn(environment(values), null, null))
  return { text: r.fill(text), missing: [...r.missing], loops: [...r.loops] }
}

it('takes the environment before the collection, and that before the globals', () => {
  const lookup = lookupIn(environment({ a: 'env' }), collection([], { variable: vars({ a: 'col', b: 'col' }) }), environment({ a: 'glo', b: 'glo', c: 'glo' }))
  expect(new Resolver(lookup).fill('{{a}} {{b}} {{c}} {{ a }}')).toBe('env col glo env')
})

it('passes over variables that are off, and takes the last of two', () => {
  const off: Environment = { name: 'Dev', values: [{ key: 'a', value: '1' }, { key: 'a', value: '2' }, { key: 'a', value: '3', enabled: false }, { key: 'b', value: 'x', enabled: false }] } // prettier-ignore
  const r = new Resolver(lookupIn(off, collection([], { variable: [{ key: 'b', value: 'y', disabled: true }] }), null))
  expect(r.fill('{{a}}{{b}}')).toBe('2{{b}}')
  expect([...r.missing]).toEqual(['b'])
})

it('follows names in values, and stops when they lead back', () => {
  expect(fill('{{url}}/x', { url: 'https://{{host}}', host: '{{name}}.example.com', name: 'a' }).text).toBe('https://a.example.com/x')
  expect(fill('{{a}}{{a}}', { a: 'x' })).toEqual({ text: 'xx', missing: [], loops: [] })
  expect(fill('{{a}}', { a: '{{b}}', b: '{{a}}' }).loops).toEqual(['a'])
})

it('names all that are missing, and keeps an empty value', () => {
  expect(fill('{{x}}{{y}}{{z}}', { z: '' })).toEqual({ text: '{{x}}{{y}}', missing: ['x', 'y'], loops: [] })
  expect(fill('{{constructor}}{{$randomCity}}', {}).missing).toEqual(['constructor', '$randomCity'])
})

it("makes Postman's own variables, unless there is one with the name", () => {
  expect(fill('{{$guid}}', {}).text).toMatch(/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/)
  expect(Math.abs(Number(fill('{{$timestamp}}', {}).text) - Date.now() / 1000)).toBeLessThan(5)
  expect(fill('{{$guid}}', { $guid: 'mine' }).text).toBe('mine')
  expect(new Resolver(() => undefined, true).fill('{{$guid}}')).toBe('{{$guid}}')
})
