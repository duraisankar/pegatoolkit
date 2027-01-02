import type { Prop } from '../../core/event-diff.ts'
import { Path, type Place } from '../../core/properties.ts'

/** The root element, or null when the text isn't valid XML. */
export function parseXml(text: string): Element | null {
  const doc = new DOMParser().parseFromString(text, 'text/xml')
  return doc.querySelector('parsererror') ? null : doc.documentElement
}

/** Position in a page list, when it has one. */
export const indexOf = (el: Element) => el.getAttribute('REPEATINGINDEX')

/** Where an element is in its event. */
export function wayTo(el: Element): Place {
  const path = new Path()
  const holders: Element[] = []
  for (let at: Element | null = el; at; at = at.parentElement) holders.unshift(at)
  for (const at of holders) path.enter(at.tagName, indexOf(at))
  return path
}

/** How many levels below `els` can open with at most `most` elements shown, when each list shows its first `per`. */
export function levelsWithin(els: Element[], per: number, most: number): number {
  let levels = 0
  let shown = els.slice(0, per)
  for (let count = shown.length; ; levels++) {
    shown = shown.flatMap((el) => [...el.children].slice(0, per))
    count += shown.length
    if (shown.length === 0 || count > most) return levels
  }
}

export function toProp(el: Element): Prop {
  const kids = [...el.children].map(toProp)
  return { name: el.tagName, index: indexOf(el), text: kids.length ? '' : (el.textContent ?? ''), kids }
}
