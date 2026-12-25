/**
 * Settings as text for browser storage, and back. What is stored may be old,
 * damaged or changed by hand, so each value is checked by itself: one that no
 * longer fits gives way to its default, and the others stay.
 */

/** Makes a setting from what was stored, or its default when that does not fit. */
export type Kind<T> = (stored: unknown) => T
type Check<T> = (stored: unknown) => stored is T

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const isFlag = (v: unknown): v is boolean => typeof v === 'boolean'
/** A width or height, px. */
export const isSize = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

export const one = <T>(first: T, fits: Check<T>): Kind<T> => (v) => (fits(v) ? v : first)
export const flag = (first: boolean) => one(first, isFlag)
export const size = (first: number) => one(first, isSize)
export const choice = <T extends string>(first: T, ...others: T[]) => one(first, (v): v is T => [first, ...others].includes(v as T))
export const names: Kind<string[]> = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : [])
/** Values by name, such as the width of each column. Empty at first. */
export const each = <T>(fits: Check<T>): Kind<Record<string, T>> => (v) => (isObject(v) ? (Object.fromEntries(Object.entries(v).filter(([, x]) => fits(x))) as Record<string, T>) : {})
/** Settings with a kind each. Those it does not name are dropped. */
export const group = <T extends object>(kinds: { [K in keyof T]: Kind<T[K]> }): Kind<T> => (v) =>
  Object.fromEntries(Object.entries<Kind<unknown>>(kinds).map(([name, kind]) => [name, kind(isObject(v) ? v[name] : undefined)])) as T

/** Whether two settings are the same, whatever the order of their names. */
export function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return a === b
  if (Array.isArray(a) !== Array.isArray(b) || Object.keys(a).length !== Object.keys(b).length) return false
  return Object.entries(a).every(([name, v]) => Object.hasOwn(b, name) && same(v, (b as Record<string, unknown>)[name]))
}

function parse(text: string | null): unknown {
  try {
    return JSON.parse(text ?? '')
  } catch {
    return undefined
  }
}
export const read = <T extends object>(text: string | null, kind: Kind<T>): T => kind(parse(text))

/** The stored text with one part of the settings replaced. Keeps only what differs from the defaults, so that a later, better default reaches everyone who did not choose. */
export function write<T extends object>(text: string | null, kind: Kind<T>, part: keyof T, value: T[keyof T]): string {
  const first = kind(undefined)
  const differs = (now: object, base: object) => Object.fromEntries(Object.entries(now).filter(([name, v]) => !same(v, (base as Record<string, unknown>)[name])))
  const all = { ...read(text, kind), [part]: value }
  return JSON.stringify(Object.fromEntries(Object.entries(all).map(([name, v]) => [name, differs(v as object, first[name as keyof T] as object)])))
}
