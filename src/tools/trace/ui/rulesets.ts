import type { Trace } from '../core/trace.ts'

/**
 * Ruleset colours, blue through purple only: red, yellow and green read as
 * status. `deep` is a darker shade, which keeps neighbouring hues apart.
 */
export const COLOURS = [
  { hue: 250, deep: false },
  { hue: 310, deep: false },
  { hue: 215, deep: true },
  { hue: 285, deep: true },
  { hue: 210, deep: false },
  { hue: 320, deep: true },
]
export const OTHER = COLOURS.length

/**
 * Colour slot per string id: -1 for no ruleset, OTHER past the last colour.
 * Versions of a ruleset share a slot. The team's own rulesets are ranked ahead
 * of Pega's, then by how often they appear.
 */
export function rulesetSlots(t: Pick<Trace, 'count' | 'strings' | 'text'>): Int8Array {
  const perId = new Map<number, number>()
  for (let i = 0; i < t.count; i++) {
    const id = t.text.ruleset[i]
    if (t.strings[id] !== '') perId.set(id, (perId.get(id) ?? 0) + 1)
  }
  const name = (id: number) => t.strings[id].replace(/ [\d-]+$/, '')
  const totals = new Map<string, number>()
  for (const [id, n] of perId) totals.set(name(id), (totals.get(name(id)) ?? 0) + n)
  const builtIn = (s: string) => (/^pega/i.test(s) ? 1 : 0)
  const ranked = [...totals].sort(([a, m], [b, n]) => builtIn(a) - builtIn(b) || n - m).map(([s]) => s)

  const slots = new Int8Array(t.strings.length).fill(-1)
  for (const id of perId.keys()) slots[id] = Math.min(ranked.indexOf(name(id)), OTHER)
  return slots
}
