import { expect, it } from 'vitest'
import { EVENT_TYPES } from '#tools/trace/core/event-types.ts'
import { Flag } from '#tools/trace/core/trace.ts'
import { pegaRow, pegaStatus } from '#tools/trace/ui/pega-colours.ts'
import { ev, index, step } from './helpers.ts'

const colours = (...events: string[]) => {
  const { t } = index(events)
  return events.map((_, i) => pegaRow(t, i))
}

it('colours activity processing grey, darker where the rule number is odd', () => {
  const numbered = (n: number) => step('Begin', 1, { ActivityNumber: n })
  expect(colours(numbered(1), numbered(22), numbered(23), numbered(308))).toEqual(['bg-pega-odd', 'bg-pega-even', 'bg-pega-odd', 'bg-pega-even'])
  expect(colours(ev('When Begin', 'When Begin', { ActivityNumber: 21 }), ev('Data Transform Begin', 'Data Transform Begin'))).toEqual(['bg-pega-odd', 'bg-pega-even'])
})
it('colours flows, decisions, declarative rules and interactions orange, whatever their rule number', () => {
  const types = ['Flow', 'Declare DecisionTable', 'Declare Expression', 'Declare Trigger', 'Interaction']
  expect(new Set(colours(...types.map((type) => ev(type, type, { ActivityNumber: 1 }))))).toEqual(new Set(['bg-pega-rule']))
})
it('colours the database and cache light blue', () => {
  expect(new Set(colours(...['DB Query', 'DB Cache', 'Named Transactions'].map((type) => ev(type, type))))).toEqual(new Set(['bg-pega-db']))
})
it('gives every type a colour', () => {
  for (const colour of colours(...EVENT_TYPES.map((type) => ev(type.name, type.name)))) expect(colour).toMatch(/^bg-/)
})
it('colours a status by the worst it has, and leaves a good one alone', () => {
  const flags = (status: string) => index([step('End', 1, { mStepStatus: status })]).t.flags[0]
  expect(['Good', 'Warn', 'Fail', 'Exception'].map((s) => pegaStatus(flags(s)))).toEqual(['', 'bg-message', 'bg-pega-fail', 'bg-pega-exception text-pega-on-exception'])
  expect(pegaStatus(Flag.warn | Flag.exception)).toBe('bg-pega-exception text-pega-on-exception')
})
