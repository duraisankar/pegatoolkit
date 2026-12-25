import { getContext, setContext } from 'svelte'
import { Path, refersTo } from '../../core/properties.ts'
import type { Wanted } from '../../core/query.ts'
import { indexOf } from './xml.ts'

/** The values in an event that the search asked for by property, and the elements around them. */
export interface Found {
  values: ReadonlySet<Element>
  holders: ReadonlySet<Element>
}
export const NOTHING: Found = { values: new Set(), holders: new Set() }

/** `root` is the whole event. */
export function foundIn(root: Element, wanted: Wanted[]): Found {
  if (wanted.length === 0) return NOTHING
  const values = new Set<Element>()
  const holders = new Set<Element>()
  const path = new Path()
  /** True when something was found in there. */
  const visit = (el: Element): boolean => {
    path.enter(el.tagName, indexOf(el))
    let found = false
    if (el.children.length > 0) {
      for (const kid of el.children) if (visit(kid)) found = true
      if (found) holders.add(el)
    } else {
      const text = () => el.textContent ?? ''
      path.note(el.tagName, text)
      found = path.isValue && wanted.some((w) => refersTo(w.reference, path) && w.passes(text().trim()))
      if (found) values.add(el)
    }
    path.leave()
    return found
  }
  visit(root)
  return { values, holders }
}

const KEY = Symbol('found')
export const shareFound = (found: () => Found) => setContext(KEY, found)
/** What was found in the event whose details these are. */
export const useFound = () => getContext<() => Found>(KEY)
