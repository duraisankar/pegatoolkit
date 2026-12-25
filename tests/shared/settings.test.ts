import { describe, expect, it } from 'vitest'
import { choice, each, flag, group, isSize, names, read, same, size, write } from '#shared/core/settings.ts'

const kind = group({
  display: group({ widths: each(isSize), order: names, colours: flag(true) }),
  layout: group({ dock: choice('bottom', 'right'), panel: size(280) }),
})
const first = kind(undefined)

describe('settings', () => {
  it('are the defaults when nothing usable is stored', () => {
    expect(first).toEqual({ display: { widths: {}, order: [], colours: true }, layout: { dock: 'bottom', panel: 280 } })
    for (const text of [null, '', '{oops', 'null', '[]', '7', '{"display":[],"layout":"x"}']) expect(read(text, kind), String(text)).toEqual(first)
  })
  it('come back as they were saved', () => {
    const display = { widths: { name: 300 }, order: ['b', 'a'], colours: false }
    expect(read(write(null, kind, 'display', display), kind)).toEqual({ ...first, display })
  })
  it('lose only the values that no longer fit', () => {
    const text = JSON.stringify({ display: { widths: { a: 90, b: 'wide', c: -1, d: null }, order: ['a', 3, 'a'], colours: 'no', gone: 1 }, layout: { dock: 'left', panel: 400 }, old: true })
    expect(read(text, kind)).toEqual({ display: { widths: { a: 90 }, order: ['a'], colours: true }, layout: { dock: 'bottom', panel: 400 } })
  })
  it('are saved one part at a time, and leave the other as it is stored', () => {
    const text = write(null, kind, 'display', { ...first.display, colours: false })
    expect(read(write(text, kind, 'layout', { dock: 'right', panel: 280 }), kind)).toEqual({ display: { ...first.display, colours: false }, layout: { dock: 'right', panel: 280 } })
  })
  it('store only what differs from the defaults, and nothing they do not know', () => {
    expect(JSON.parse(write('{"old":1}', kind, 'layout', { dock: 'bottom', panel: 300 }))).toEqual({ display: {}, layout: { panel: 300 } })
  })
  it('never share a default that one could change for all', () => {
    kind(undefined).display.order.push('x')
    expect(kind(undefined).display.order).toEqual([])
  })
  it('are the same whatever the order of their names, but not of a list', () => {
    expect(same({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true)
    expect(same({ a: [1, 2] }, { a: [2, 1] })).toBe(false)
    expect(same({ a: undefined }, { b: undefined })).toBe(false)
    expect(same([], {})).toBe(false)
  })
})
