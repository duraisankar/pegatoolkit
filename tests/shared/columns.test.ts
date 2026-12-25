import { describe, expect, it } from 'vitest'
import { columnChoices, inOrder, isShown, move, setShown } from '#shared/core/columns.ts'

const all = ['line', 'name', 'type', 'status', 'size'].map((id) => ({ id, label: id, initial: id !== 'size' }))
const first = all.map((c) => c.id)
const ids = (order: string[]) => inOrder(all, order).map((c) => c.id)
/** The order after some moves, each of a column to the place of another. */
function after(...moves: [string, string][]) {
  const choices = columnChoices(undefined)
  for (const [id, place] of moves) move(choices, all, id, place)
  return choices.order
}

describe('the columns of a grid', () => {
  it('have their first order until the user changes it', () => {
    expect(ids([])).toEqual(first)
  })
  it('take the place of another when moved, up or down', () => {
    expect(after(['status', 'line'])).toEqual(['status', 'line', 'name', 'type', 'size'])
    expect(after(['line', 'type'])).toEqual(['name', 'type', 'line', 'status', 'size'])
  })
  it('stay complete, wherever one goes', () => {
    for (const id of first) for (const to of first) expect(ids(after([id, to])).toSorted()).toEqual(first.toSorted())
  })
  it('find their place when added later, and are forgotten when gone', () => {
    expect(ids(['size', 'line', 'gone', 'name', 'status'])).toEqual(['size', 'line', 'name', 'type', 'status'])
  })
  it('leave nothing to save when all is as it was at first', () => {
    const choices = columnChoices(undefined)
    move(choices, all, 'line', 'type')
    move(choices, all, 'line', 'name')
    setShown(choices, all[4], true)
    expect(isShown(choices, all[4])).toBe(true)
    setShown(choices, all[4], false)
    expect(choices).toEqual(columnChoices(undefined))
  })
})
