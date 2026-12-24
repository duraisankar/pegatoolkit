import { describe, expect, it } from 'vitest'
import { BEGIN, END, EVENT_TYPES, eventTypeIndex, pairKind } from '#tools/trace/core/event-types.ts'
import { Flag } from '#tools/trace/core/trace.ts'
import { ev, index } from './helpers.ts'

describe('event types', () => {
  it.each(EVENT_TYPES.filter((t) => t.pair).map((t) => [t.name, t] as const))('%s pairs its begin and end', (_, type) => {
    const kind = (v: string) => (type.pair!.by === 'eventName' ? pairKind(type, v, '') : pairKind(type, '', v))
    for (const b of type.pair!.begin) expect(kind(b.toUpperCase())).toBe(BEGIN)
    for (const e of type.pair!.end) expect(kind(e)).toBe(END)
    expect(kind('something else')).toBe(0)
  })
  it('resolves names and aliases without case', () => {
    expect(EVENT_TYPES[eventTypeIndex('step BEGIN')].name).toBe('Step')
    expect(eventTypeIndex('Brand New')).toBe(0)
  })
  it('shows unknown types by their own name', () => {
    expect(index([ev('Brand New', 'x')]).get('type', 0)).toBe('Brand New')
  })
  it('types a Data Flow by event name when its type is empty', () => {
    expect(index([ev('', 'Data Flow Start')]).get('type', 0)).toBe('Data Flow')
  })
})

describe('columns', () => {
  const name = (type: string, fields: Record<string, string>, attrs = '') => index([ev(type, 'x', fields, attrs)]).get('name', 0)
  it('derives names', () => {
    const key = 'RULE-OBJ-ACTIVITY WORK SAVE #2026 GMT'
    expect(name('Activity', { EventKey: 'WORK- Save' })).toBe('Save')
    expect(name('Activity', { EventKey: 'Rule-Obj-When Work.IsNew' })).toBe('Rule-Obj-When Work.IsNew')
    expect(name('Activity', { EventKey: key }, 'inskey="k" keyname="Work.Save"')).toBe('Work.Save')
    expect(name('Activity', { EventKey: key })).toBe('WORK SAVE #2026 GMT')
    expect(name('Activity', { EventKey: 'NoSpaces' })).toBe('NoSpaces')
    expect(name('Data Pages', { EventKey: key }, 'inskey="k" keyname="X D_Cust#123[ID:1]"')).toBe('D_Cust[ID:1]')
    expect(name('DB Query', { DBTNote: '', DBTHighLevelOp: 'list' })).toBe('list')
    expect(name('DB Query', { DBTHighLevelOp: 'root' })).toBe('')
    expect(name('Alert', { AlertLabel: 'Slow', EventKey: 'A B' })).toBe('Slow')
    expect(name('Log Messages', { EventKey: 'keep all words' })).toBe('keep all words')
  })
  it('uses each type’s own fields', () => {
    const a = index([ev('Interaction', 'Interaction Begin', { InteractionBytes: 49, StepMethod: 'no' })])
    expect(a.get('status', 0)).toBe('49(b)')
    expect(a.get('stepMethod', 0)).toBe('')
    const b = index([ev('Action Begin', 'Action Begin', { ActionTargetPageName: 'A', ActionSourcePageName: 'B' })])
    expect(b.get('stepPage', 0)).toBe('A ← B')
    const c = index([ev('ADP Load', 'Loaded', {}, '', '<OptionalProperties><pagedata><ADPLoadPageName>D_X</ADPLoadPageName><BGTracerKey>C D_X#1</BGTracerKey></pagedata></OptionalProperties>')])
    expect([c.get('stepPage', 0), c.get('name', 0), c.get('stepMethod', 0)]).toEqual(['D_X', 'D_X', 'Loaded'])
    const d = index([ev('Flow', 'x', {}, 'rsname="R" rsvers="01-02"', '<OptionalProperties><ActivityNumber>7</ActivityNumber></OptionalProperties>')])
    expect([d.get('ruleNo', 0), d.get('ruleset', 0)]).toEqual(['7', 'R 01-02'])
  })
  it('flags statuses', () => {
    const { t } = index(['Failed', 'a warning', 'Exception', 'Good'].map((s) => ev('Flow', 'x', { mStepStatus: s })))
    expect([...t.flags]).toEqual([Flag.fail, Flag.warn, Flag.exception, 0])
  })
})
