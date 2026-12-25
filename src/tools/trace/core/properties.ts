/**
 * Properties of an event and of its pages: finds their values in the XML, and
 * reads references to them such as `primary.pyStatusWork`, `Address.City` or
 * `param.OrderID`. Everything here also runs in workers, which have no DOM.
 */
import { unescapeXml } from './xml-text.ts'

/** Elements of an event that hold a page, with the element that names it. The first word is what a query calls it. */
export const PAGE_ELEMENTS = {
  primary: { content: 'PrimaryPageContent', name: 'PrimaryPageName', label: 'Primary page' },
  param: { content: 'ParameterPageContent', name: 'ParameterPageName', label: 'Parameter page' },
  local: { content: 'LocalVariables', name: '', label: 'Local variables' },
  target: { content: 'ActionTargetPageContent', name: 'ActionTargetPageName', label: 'Target page of an action' },
  source: { content: 'ActionSourcePageContent', name: 'ActionSourcePageName', label: 'Source page of an action' },
} as const
export type PageId = keyof typeof PAGE_ELEMENTS
/** Where a value is: on a page, or in the event itself. */
export type Holder = PageId | 'event'

const HOLDERS = new Map<string, Holder>((Object.keys(PAGE_ELEMENTS) as PageId[]).map((id) => [PAGE_ELEMENTS[id].content.toLowerCase(), id]))
const NAME_OF = new Map<string, string>(Object.values(PAGE_ELEMENTS).map((p) => [p.content.toLowerCase(), p.name.toLowerCase()]))
const PAGE_NAMES = new Set(NAME_OF.values())
/** What a reference can start with to look on one page, or with `page` on any. */
const SCOPES = new Map<string, Holder | 'page'>([
  ...[...Object.keys(PAGE_ELEMENTS), 'event', 'page'].map((s): [string, Holder | 'page'] => [s, s as Holder | 'page']),
  ['locals', 'local'], ['parameter', 'param'],
]) // prettier-ignore

/**
 * The way to a value. `names` starts with the page's name, or for the event
 * itself with one of its elements. Both lists are used again for the next
 * value, and may be longer than `depth`.
 */
export interface Place {
  holder: Holder
  names: string[]
  /** Position in a list or group for each name, or '' without one. */
  indexes: string[]
  depth: number
}

/** Tells what an element adds to the way to the values in it. The DOM and `eachValue` both go by this. */
export class Path implements Place {
  holder: Holder = 'event'
  names: string[] = []
  indexes: string[] = []
  depth = 0
  /** Elements entered, the event itself included, and for each whether it added a name or an index. */
  #entered: number[] = []
  #pageNames = new Map<string, string>()

  enter(tag: string, index: string | null) {
    const level = this.#entered.length
    let adds = 1
    if (level === 0) adds = 0
    else if (level === 1) {
      const low = tag.toLowerCase()
      this.holder = HOLDERS.get(low) ?? 'event'
      if (this.holder !== 'event') tag = this.#pageNames.get(NAME_OF.get(low)!) ?? ''
    } else if (level === 2 && tag.toLowerCase() === 'pagedata') adds = 0
    else if (index !== null && tag.toLowerCase() === 'rowdata') adds = 2
    if (adds === 1) {
      this.names[this.depth] = tag
      this.indexes[this.depth++] = index ?? ''
    } else if (adds === 2) this.indexes[this.depth - 1] = index!
    this.#entered.push(adds)
  }
  leave() {
    const adds = this.#entered.pop()
    if (adds === 1) this.depth--
    else if (adds === 2) this.indexes[this.depth - 1] = ''
  }
  /** Remembers a page's name, which Pega writes before the page. */
  note(tag: string, value: () => string) {
    if (this.#entered.length === 2 && PAGE_NAMES.has(tag.toLowerCase())) this.#pageNames.set(tag.toLowerCase(), value().trim())
  }
  /** A page is not a value itself, however empty. */
  get isValue() {
    return this.depth > (this.holder === 'event' ? 0 : 1)
  }
}

const NAME_END = /[\s/>]/g
const INDEX = /\sREPEATINGINDEX="([^"]*)"/i
const LT = 60, GT = 62, SLASH = 47, BANG = 33, QUESTION = 63, DQ = 34, SQ = 39, EQ = 61 // prettier-ignore

/**
 * Calls back for each value in the XML of one event. The text is only taken
 * out of the XML when it is asked for, as most values are not. Broken XML may
 * hide values but never stops it.
 */
export function eachValue(xml: string, onvalue: (place: Place, text: () => string) => void) {
  const path = new Path()
  const tags: string[] = []
  let leaf = false // whether the element last opened has no elements in it so far
  let from = 0
  let to = 0
  const text = () => textOf(xml, from, to)

  for (let at = 0; (at = xml.indexOf('<', at)) >= 0; ) {
    const c = xml.charCodeAt(at + 1)
    if (c === BANG || c === QUESTION) {
      const end = xml.startsWith('<!--', at) ? '-->' : xml.startsWith('<![', at) ? ']]>' : '>'
      const close = xml.indexOf(end, at + 2)
      if (close < 0) return
      at = close + end.length
    } else if (c === SLASH) {
      const gt = xml.indexOf('>', at)
      if (gt < 0) return
      const tag = xml.slice(at + 2, gt).trimEnd()
      // An end without its begin is left out; a begin without its end closes with what holds it.
      const open = tags.lastIndexOf(tag)
      if (open >= 0) {
        if (leaf && open === tags.length - 1) {
          to = at
          if (tags.length === 2) path.note(tag, text)
          if (path.isValue) onvalue(path, text)
        }
        for (; tags.length > open; tags.pop()) path.leave()
        leaf = false
      }
      at = gt + 1
    } else if (isNameStart(c)) {
      NAME_END.lastIndex = at + 2
      const end = NAME_END.exec(xml)?.index ?? -1
      const gt = end < 0 ? -1 : tagEnd(xml, end)
      if (gt < 0) {
        at++
        continue
      }
      const tag = xml.slice(at + 1, end)
      const index = gt - end > 16 ? INDEX.exec(xml.slice(end, gt)) : null
      path.enter(tag, index && unescapeXml(index[1]))
      from = to = gt + 1
      if (xml.charCodeAt(gt - 1) === SLASH) {
        if (path.isValue) onvalue(path, text)
        path.leave()
        leaf = false
      } else {
        tags.push(tag)
        leaf = true
      }
      at = gt + 1
    } else at++ // a stray "<" in text
  }
}

const isNameStart = (c: number) => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || c === 95 || c >= 128

/** The end of a start tag. A ">" may be inside a quoted attribute. */
function tagEnd(xml: string, from: number): number {
  let quote = 0
  for (let i = from; i < xml.length; i++) {
    const c = xml.charCodeAt(i)
    if (quote) {
      if (c === quote) quote = 0
    } else if (c === GT) return i
    else if ((c === DQ || c === SQ) && xml.charCodeAt(i - 1) === EQ) quote = c
    else if (c === LT) return -1
  }
  return -1
}

function textOf(xml: string, from: number, to: number): string {
  const raw = xml.slice(from, to)
  if (!raw.includes('<')) return unescapeXml(raw)
  return raw.split(/(<!\[CDATA\[.*?\]\]>|<!--.*?-->)/is).map((s) => (/^<!\[CDATA\[/i.test(s) ? s.slice(9, -3) : s.startsWith('<!--') ? '' : unescapeXml(s))).join('') // prettier-ignore
}

interface Step {
  /** Null for a `*` alone, which stands for any number of levels. */
  name: ((name: string) => boolean) | null
  /** The name in lower case, when it has no `*`. */
  literal?: string
  index?: string
}
/** What a reference in a query looks for. */
export interface Reference {
  /** Null to look everywhere. */
  scope: Holder | 'page' | null
  steps: Step[]
}

const STEP = String.raw`[\w@*-]+(?:\([^()]*\))?`
const REFERENCE = new RegExp(String.raw`^\.?${STEP}(?:\.${STEP})*$`)
export const isReference = (s: string) => REFERENCE.test(s) && /[a-z_*]/i.test(s)

/**
 * Reads a reference. After a page such as `primary` it gives the whole way
 * from the top of that page. Otherwise it gives the last part of the way: a
 * property at any depth, or `pyWorkPage.pyStatusWork` with the page's name.
 */
export function readReference(reference: string): Reference {
  const parts = reference.replace(/^\./, '').toLowerCase().match(new RegExp(STEP, 'g')) ?? []
  // On its own the word is a property, as in `source=x`.
  const scope = (parts.length > 1 && SCOPES.get(parts[0]!)) || null
  const steps = parts.slice(scope ? 1 : 0).map((part): Step => {
    const [, name = '', index] = /^([^(]*)(?:\((.*)\))?$/.exec(part)!
    if (name === '*') return { name: null }
    if (!name.includes('*')) return { name: (n: string) => n.toLowerCase() === name, literal: name, index }
    const pattern = new RegExp(`^${name.split('*').join('.*')}$`, 'i')
    return { name: (n) => pattern.test(n), index }
  })
  return { scope, steps: scope ? steps : [{ name: null }, ...steps] }
}

/** Whether a reference is about the value at a place. */
export function refersTo({ scope, steps }: Reference, { holder, names, indexes, depth }: Place): boolean {
  if (scope && (scope === 'page' ? holder === 'event' : scope !== holder)) return false
  // Nearly all values are told apart here.
  const last = steps[steps.length - 1]
  if (last.literal !== undefined && names[depth - 1].toLowerCase() !== last.literal) return false
  const fits = (s: number, d: number): boolean => {
    if (s === steps.length) return d === depth
    const { name, index } = steps[s]
    if (!name) {
      for (let i = d; i <= depth; i++) if (fits(s + 1, i)) return true
      return false
    }
    return d < depth && name(names[d]) && (index === undefined || indexes[d].toLowerCase() === index) && fits(s + 1, d + 1)
  }
  return fits(0, scope && holder !== 'event' ? 1 : 0)
}
