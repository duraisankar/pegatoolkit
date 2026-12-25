import { expect, it } from 'vitest'
import { EVENT_TYPES, eventTypeIndex } from '#tools/trace/core/event-types.ts'
import { TYPE_COLOURS } from '#tools/trace/ui/type-colours.ts'

const colour = (type: string) => TYPE_COLOURS[eventTypeIndex(type)]

it('gives the most common types a colour of their own, and the rest none', () => {
  const common = ['Activity', 'Step', 'Data Transform', 'Action', 'When', 'DB Query'].map(colour)
  expect(common).not.toContain(null)
  expect(new Set(common.map((c) => JSON.stringify(c))).size).toBe(common.length)
  expect(colour('Data Pages')).toBe(colour('DB Query'))
  expect(colour('Flow')).toBeNull()
  expect(colour('a type that Pega adds later')).toBeNull()
  expect(TYPE_COLOURS).toHaveLength(EVENT_TYPES.length)
})
it('uses no hue that reads as a status or an alert, and no shade like that of the selected row', () => {
  for (const c of TYPE_COLOURS) {
    if (!c) continue
    expect(c.hue >= 215 && c.hue <= 315).toBe(true)
    if (c.deep) expect(Math.abs(c.hue - 265)).toBeGreaterThan(20)
  }
})
