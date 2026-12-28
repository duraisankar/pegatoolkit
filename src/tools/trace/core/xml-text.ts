const NAMED = new Map([['lt', '<'], ['gt', '>'], ['amp', '&'], ['quot', '"'], ['apos', "'"]]) // prettier-ignore

export function unescapeXml(s: string): string {
  if (!s.includes('&')) return s
  return s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (name) return NAMED.get(name) ?? all
    const code = hex ? parseInt(hex, 16) : Number(dec)
    return code <= 0x10ffff ? String.fromCodePoint(code) : all
  })
}

// Short texts that start with a rare character are found the fastest.
const MARKUP = ['![C', '![c', '!--']
const hasMarkup = (xml: string) => MARKUP.some((s) => xml.includes(s))
/** Whether XML has CDATA, comments, or characters written as a number, so that any text in it can look different. */
export const isUneven = (xml: string) => xml.includes('&#') || hasMarkup(xml)

/** The text that a piece of XML stands for. Tags in it stay as they are. */
export function textOf(xml: string): string {
  if (!hasMarkup(xml)) return unescapeXml(xml)
  return xml.split(/(<!\[CDATA\[.*?\]\]>|<!--.*?-->)/is).map((s) => (/^<!\[CDATA\[/i.test(s) ? s.slice(9, -3) : s.startsWith('<!--') ? '' : unescapeXml(s))).join('') // prettier-ignore
}

/** Whether `textOf` can give anything else than the XML itself. */
export const hasOtherText = (xml: string) => xml.includes('&') || hasMarkup(xml)

/** Chrome can't run a pattern for some thousands of characters, and the start of a text is enough to rule out nearly all XML. */
const SPELLED = 200

/**
 * Tells quickly, from XML in lower case, whether a text can be in it with some
 * of its characters escaped. Any character can be written as a number, so a
 * yes has to be checked against `textOf`. A no is certain.
 */
export function mayBeEscaped(text: string): (low: string) => boolean {
  const names = [...text].map((c) => [...NAMED].flatMap(([name, char]) => (char === c ? [name] : [])))
  const spelled = new RegExp([...text].slice(0, SPELLED).map((c, i) => `(?:${c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}|&(?:${['#x?[\\da-f]+', ...names[i]].join('|')});)`).join(''))
  const escapes = ['&#', ...new Set(names.flat().map((name) => `&${name};`))]
  return (low) => hasMarkup(low) || (escapes.some((s) => low.includes(s)) && spelled.test(low))
}
