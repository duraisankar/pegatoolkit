/** The XML of an event as fields and lists, with all that is in it. Runs in workers, which have no DOM. */
import type { Fields, Value } from './toon.ts'
import { unescapeXml } from './xml-text.ts'

export interface Node {
  tag: string
  attributes: [name: string, value: string][]
  kids: Node[]
  /** The text directly in it. */
  text: string
  /** Where it is in the XML. */
  from: number
  to: number
}

const TOKEN = /<!--[^]*?-->|<\?[^]*?\?>|<!\[CDATA\[([^]*?)\]\]>|<\/([^\s>]+)\s*>|<([A-Za-z_\x80-\uffff][^\s/>]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g
const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

/** Reads one element. Of broken XML nothing is lost: what is no tag is text, and what has no end closes with what holds it. */
export function readXml(xml: string): Node | null {
  const top: Node = { tag: '', attributes: [], kids: [], text: '', from: 0, to: xml.length }
  const open = [top]
  let last = 0
  for (const m of xml.matchAll(TOKEN)) {
    const [all, data, end, begin, attributes, empty] = m
    const inside = open[open.length - 1]
    if (m.index > last) inside.text += unescapeXml(xml.slice(last, m.index))
    last = m.index + all.length
    if (data !== undefined) inside.text += data
    else if (begin !== undefined) {
      const node: Node = { tag: begin, attributes: [], kids: [], text: '', from: m.index, to: empty ? last : xml.length }
      if (attributes) for (const [, name, a, b] of attributes.matchAll(ATTRIBUTE)) node.attributes.push([name, unescapeXml(a ?? b)])
      inside.kids.push(node)
      if (!empty) open.push(node)
    } else if (end !== undefined) {
      const at = open.findLastIndex((n) => n.tag === end)
      if (at > 0) for (const n of open.splice(at)) n.to = last
    }
  }
  if (last < xml.length) open[open.length - 1].text += unescapeXml(xml.slice(last))
  return top.kids[0] ?? null
}

// Pega marks lists with these. Here the brackets of a list, and the names in a group, say the same.
const INDEX = 'REPEATINGINDEX'
const TYPE = 'REPEATINGTYPE'
const attribute = (n: Node, name: string) => n.attributes.find(([k]) => k.toUpperCase() === name)?.[1]

/** What is in an element: a text, fields, or a list. */
export function valueOf(n: Node, indexed = false): Value {
  const attributes = n.attributes.filter(([k]) => k.toUpperCase() !== TYPE && (indexed || k.toUpperCase() !== INDEX))
  const type = attribute(n, TYPE)
  if (n.kids.length === 0 && attributes.length === 0) {
    if (type === undefined || n.text.trim() !== '') return n.text
    return /group/i.test(type) ? new Map() : []
  }
  // Pega puts the values of a page in an element of their own.
  const [only] = n.kids
  const kids = n.kids.length === 1 && only.tag === 'pagedata' && only.attributes.length === 0 && only.text.trim() === '' ? only.kids : n.kids
  const blank = n.text.trim() === ''
  if (attributes.length === 0 && blank && kids.length > 0 && kids.every((k) => k.tag === 'rowdata' && attribute(k, INDEX) !== undefined)) return together(kids)

  const out: Fields = new Map()
  for (const [name, value] of attributes) add(out, name, value)
  const byTag = new Map<string, Node[]>()
  for (const k of kids) {
    const same = byTag.get(k.tag)
    if (same) same.push(k)
    else byTag.set(k.tag, [k])
  }
  for (const [tag, same] of byTag) {
    add(out, tag, same.length > 1 || attribute(same[0], INDEX) !== undefined ? together(same) : valueOf(same[0]))
  }
  if (!blank) add(out, 'text', n.text)
  return out
}

/** Elements with the same name: a list, or by their names in a group. */
function together(nodes: Node[]): Value {
  const indexes = nodes.map((n) => attribute(n, INDEX))
  if (indexes.every((index, i) => index === undefined || index === String(i + 1)) && new Set(indexes.map((i) => i === undefined)).size === 1) return nodes.map((n) => valueOf(n))
  if (!indexes.includes(undefined) && new Set(indexes).size === nodes.length) return new Map(nodes.map((n, i) => [indexes[i]!, valueOf(n)]))
  return nodes.map((n) => valueOf(n, true))
}

/** An attribute and an element can have the same name. */
function add(out: Fields, name: string, value: Value) {
  while (out.has(name)) name = `@${name}`
  out.set(name, value)
}
