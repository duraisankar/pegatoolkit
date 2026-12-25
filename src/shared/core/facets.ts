/** The values of a field that a list can be filtered by, and which of them a query picks. */
import { quote } from './query.ts'

export interface FacetValue {
  value: string
  /** How many rows have it, or null while that is not known. */
  count: number | null
}
export interface Facet {
  values: FacetValue[]
  /** How many different values there are, shown or not. */
  total: number
}
/** What a query asks for or excludes. */
export interface Picked {
  only: string[]
  not: string[]
}
/** Makes the test for some wanted values, as `matcher` in query.ts does. */
export type Matcher = (wanted: string[]) => (value: string) => boolean

const raw = (v: string) => (v.includes('*') ? v : quote(v))
const testOf = (matcher: Matcher, values: string[]) => matcher(values.map(raw))

/** The values to list, with those in the query even when they are not among them. `missing` is the count of those. */
export function listed(values: FacetValue[], { only, not }: Picked, matcher: Matcher, missing: number | null = 0) {
  const on = testOf(matcher, only)
  const off = testOf(matcher, not)
  const found = values.map((v) => ({ ...v, on: on(v.value), off: off(v.value) }))
  const added = [...new Set([...only, ...not])] // a query can name a value twice
    .filter((v) => !values.some((x) => testOf(matcher, [v])(x.value)))
    .map((value) => ({ value, count: missing, on: only.includes(value), off: not.includes(value) }))
  return [...added, ...found]
}

/** The first values that hold a text, and those that are picked wherever they stand. */
export function firstOf(values: FacetValue[], find: string, limit: number, { only, not }: Picked, matcher: Matcher): Facet {
  const q = find.toLowerCase()
  const found = q ? values.filter((v) => v.value.toLowerCase().includes(q)) : values
  const picked = testOf(matcher, [...only, ...not])
  return { values: found.filter((v, i) => i < limit || picked(v.value)), total: found.length }
}

/** Picks a value, or lets go of one that is picked or excluded. */
export function toggled(picked: Picked, value: string, matcher: Matcher): Picked {
  const without = (list: string[]) => list.filter((v) => v !== value && !testOf(matcher, [v])(value))
  const only = without(picked.only)
  const not = without(picked.not)
  if (only.length === picked.only.length && not.length === picked.not.length) only.push(value)
  return { only, not }
}

/** Whether a query asks for each of some values. */
export const allPicked = (values: string[], { only }: Picked, matcher: Matcher) => values.length > 0 && values.every(testOf(matcher, only))

/** Picks several values as one, or lets go of them when all are picked. */
export function toggledAll(picked: Picked, values: string[], matcher: Matcher): Picked {
  const without = (list: string[]) => list.filter((v) => !values.includes(v) && !values.some(testOf(matcher, [v])))
  return { only: [...without(picked.only), ...(allPicked(values, picked, matcher) ? [] : values)], not: without(picked.not) }
}

/** Leaves a value out. */
export const excluded = ({ only, not }: Picked, value: string): Picked => ({
  only: only.filter((v) => v !== value),
  not: not.includes(value) ? not : [...not, value],
})
