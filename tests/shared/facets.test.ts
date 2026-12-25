import { describe, expect, it } from 'vitest'
import { excluded, firstOf, listed, toggled } from '#shared/core/facets.ts'
import { matcher } from '#shared/core/query.ts'

const values = [{ value: 'Step', count: 9 }, { value: 'step', count: 4 }, { value: 'When', count: 3 }, { value: '', count: 1 }] // prettier-ignore
const NONE = { only: [], not: [] }

describe('the values of a filter', () => {
  it('tells which values are picked and which are excluded, in any letter case', () => {
    const out = listed(values, { only: ['STEP'], not: ['When'] }, matcher)
    expect(out.map((v) => [v.value, v.on, v.off])).toEqual([['Step', true, false], ['step', true, false], ['When', false, true], ['', false, false]])
  })
  it('lists a value of the query that nothing has, once', () => {
    const out = listed(values, { only: ['Activity', 'Activity'], not: ['Gone'] }, matcher)
    expect(out.slice(0, 2)).toEqual([{ value: 'Activity', count: 0, on: true, off: false }, { value: 'Gone', count: 0, on: false, off: true }])
    expect(out).toHaveLength(values.length + 2)
  })
  it('keeps picked values when only the first are shown', () => {
    expect(firstOf(values, '', 1, { only: [''], not: ['when'] }, matcher)).toEqual({ values: [values[0], values[2], values[3]], total: 4 })
    expect(firstOf(values, 'ST', 1, NONE, matcher)).toEqual({ values: [values[0]], total: 2 })
  })
  it('picks a value, and lets go of one that is picked or excluded', () => {
    expect(toggled(NONE, 'Step', matcher)).toEqual({ only: ['Step'], not: [] })
    expect(toggled({ only: ['step', 'When'], not: [] }, 'Step', matcher)).toEqual({ only: ['When'], not: [] })
    expect(toggled({ only: ['When'], not: ['Step'] }, 'Step', matcher)).toEqual({ only: ['When'], not: [] })
    expect(toggled({ only: ['St*'], not: [] }, 'Step', matcher)).toEqual(NONE)
    expect(toggled({ only: ['When'], not: [] }, '', matcher)).toEqual({ only: ['When', ''], not: [] })
  })
  it('excludes a value in place of picking it', () => {
    expect(excluded({ only: ['Step', 'When'], not: ['Gone'] }, 'Step')).toEqual({ only: ['When'], not: ['Gone', 'Step'] })
    expect(excluded({ only: [], not: ['Step'] }, 'Step')).toEqual({ only: [], not: ['Step'] })
  })
})
