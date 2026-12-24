import { describe, expect, it } from 'vitest'
import { diffProps, type Prop, type PropDiff } from '#tools/trace/core/event-diff.ts'

const leaf = (name: string, text: string, index: string | null = null): Prop => ({ name, index, text, kids: [] })
const page = (name: string, kids: Prop[], index: string | null = null): Prop => ({ name, index, text: '', kids })
const brief = (d: PropDiff) => d.kids.map((k) => [k.name + (k.index ?? ''), k.left, k.right])

describe('diffProps', () => {
  it('finds nothing in equal events', () => {
    const e = page('E', [leaf('a', '1'), page('p', [leaf('b', '2')])])
    expect(diffProps(e, structuredClone(e)).changed).toBe(0)
  })
  it('counts changed, added and removed values, however deep', () => {
    const d = diffProps(page('E', [leaf('a', '1'), page('p', [leaf('b', '2'), leaf('c', '3')])]), page('E', [leaf('a', '9'), page('p', [leaf('c', '3'), leaf('d', '4')])]))
    expect(d.changed).toBe(3)
    expect(brief(d.kids[1])).toEqual([['b', '2', null], ['c', '3', '3'], ['d', null, '4']]) // prettier-ignore
  })
  it('counts a missing page by its values', () => {
    expect(diffProps(page('E', [page('p', [leaf('a', '1'), leaf('b', '2')])]), page('E', [])).changed).toBe(2)
  })
  it('tells an empty value from a missing one', () => {
    expect(diffProps(page('E', [leaf('a', '')]), page('E', [])).changed).toBe(1)
  })
  it('matches list items by position and repeated names in order', () => {
    const d = diffProps(page('E', [leaf('r', 'x', '1'), leaf('r', 'y', '2'), leaf('n', '1'), leaf('n', '2')]), page('E', [leaf('r', 'y', '2'), leaf('n', '1'), leaf('n', '3')]))
    expect(brief(d)).toEqual([['r1', 'x', null], ['r2', 'y', 'y'], ['n', '1', '1'], ['n', '2', '3']]) // prettier-ignore
  })
  it('loses nothing when the order differs', () => {
    const d = diffProps(page('E', [leaf('a', '1'), leaf('b', '2')]), page('E', [leaf('b', '2'), leaf('x', '3'), leaf('a', '1')]))
    expect(brief(d)).toEqual([['x', null, '3'], ['a', '1', '1'], ['b', '2', '2']]) // prettier-ignore
  })
})
