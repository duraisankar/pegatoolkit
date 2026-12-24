import { expect, it } from 'vitest'
import { OTHER, rulesetSlots } from '#tools/trace/ui/rulesets.ts'
import { ev, index } from './helpers.ts'

it('ranks own rulesets first, merges versions and leaves the tail neutral', () => {
  const rs = (name: string, version: string, times: number) => Array<string>(times).fill(ev('Flow', 'x', {}, `rsname="${name}" rsvers="${version}"`))
  const { t } = index([
    ...rs('Pega-A', '08-01', 3), ...rs('Pega-A', '08-02', 3), ...rs('Pega-B', '1', 5), ...rs('MyApp', '01-01-01', 1), ev('Flow', 'none'),
    ...['C', 'D', 'E', 'F'].flatMap((n, i) => rs(`Pega-${n}`, '1', 4 - i)),
  ]) // prettier-ignore
  const slots = rulesetSlots(t)
  const slot = (s: string) => slots[t.strings.indexOf(s)]
  expect(slot('MyApp 01-01-01')).toBe(0)
  expect([slot('Pega-A 08-01'), slot('Pega-A 08-02')]).toEqual([1, 1])
  expect(slot('Pega-B 1')).toBe(2)
  expect(slot('Pega-F 1')).toBe(OTHER)
  expect(slots[0]).toBe(-1)
})
