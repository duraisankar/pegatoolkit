import { describe, expect, it } from 'vitest'
import { eachValue, isReference, readReference, refersTo } from '#tools/trace/core/properties.ts'
import { ev } from './helpers.ts'

const page = (tag: string, name: string, inner: string) => `<${tag}Name>${name}</${tag}Name><${tag}Content><pagedata>${inner}</pagedata></${tag}Content>`
const XML = ev('Flow', 'x', { NodeName: 'web-1' }, 'keyname="a > b"', [
  page('PrimaryPage', 'pyWorkPage', `<pyStatusWork>Open &amp; new</pyStatusWork><Address><City><![CDATA[<Oslo>]]></City><Lines REPEATINGTYPE="PropertyList"><rowdata REPEATINGINDEX="1">a</rowdata><rowdata REPEATINGINDEX="2">b</rowdata></Lines></Address>
    <pxResults REPEATINGTYPE="PageList"><rowdata REPEATINGINDEX="1"><pyLabel>one</pyLabel></rowdata><rowdata REPEATINGINDEX="2"><pyLabel>two</pyLabel><Blank/></rowdata></pxResults>
    <Groups REPEATINGTYPE="PageGroup"><rowdata REPEATINGINDEX="Main"><pyLabel>three</pyLabel></rowdata></Groups>`),
  page('ParameterPage', '=unnamed=', '<OrderID>O-1</OrderID>'),
  '<LocalVariables><pagedata><count>1</count></pagedata></LocalVariables>',
  '<OptionalProperties><pagedata><Extra>e</Extra></pagedata></OptionalProperties>',
].join('')) // prettier-ignore

const values = (xml: string) => {
  const out: string[] = []
  eachValue(xml, ({ holder, names, indexes, depth }, text) => {
    out.push(`${holder}:${names.slice(0, depth).map((n, i) => n + (indexes[i] && `(${indexes[i]})`)).join('.')}=${text().trim()}`) // prettier-ignore
  })
  return out
}
const found = (reference: string) => {
  const out: string[] = []
  const wanted = readReference(reference)
  eachValue(XML, (place, text) => refersTo(wanted, place) && out.push(text().trim()))
  return out
}

describe('values of an event', () => {
  it('are found with the whole way to them', () => {
    expect(values(XML).slice(-13)).toEqual([
      'primary:pyWorkPage.pyStatusWork=Open & new',
      'primary:pyWorkPage.Address.City=<Oslo>',
      'primary:pyWorkPage.Address.Lines(1)=a',
      'primary:pyWorkPage.Address.Lines(2)=b',
      'primary:pyWorkPage.pxResults(1).pyLabel=one',
      'primary:pyWorkPage.pxResults(2).pyLabel=two',
      'primary:pyWorkPage.pxResults(2).Blank=',
      'primary:pyWorkPage.Groups(Main).pyLabel=three',
      'event:ParameterPageName==unnamed=',
      'param:=unnamed=.OrderID=O-1',
      'local:.count=1',
      'event:OptionalProperties.Extra=e',
    ].toSpliced(0, 0, 'event:PrimaryPageName=pyWorkPage')) // prettier-ignore
  })
  it('leave out pages, also empty ones', () => {
    expect(values('<TraceEvent><PrimaryPageContent/><ParameterPageContent><pagedata> </pagedata></ParameterPageContent></TraceEvent>')).toEqual([])
  })
  it('are read only until the callback has enough', () => {
    const upTo = (last: string) => {
      const read: string[] = []
      eachValue('<TraceEvent><A>1</A><B/><C>3</C></TraceEvent>', ({ names }) => (read.push(names[0]), names[0] === last))
      return read
    }
    expect([upTo('A'), upTo('B'), upTo('none')]).toEqual([['A'], ['A', 'B'], ['A', 'B', 'C']])
  })
  it('survive broken XML', () => {
    const at = (inner: string) => values(`<TraceEvent>${inner}</TraceEvent>`)
    expect(at('<A><B>x</A><C>y</C>')).toEqual(['event:C=y'])
    expect(at('</Z><A>1 < 2</A>')).toEqual(['event:A=1 &lt; 2'.replace('&lt;', '<')])
    expect(values('<TraceEvent><A>x</A><B>cut o')).toEqual(['event:A=x'])
    expect(values('<TraceEvent><A>x</A><B attr="cut')).toEqual(['event:A=x'])
  })
})

describe('references', () => {
  it.each<[string, string[]]>([
    ['pyStatusWork', ['Open & new']],
    ['.PYSTATUSWORK', ['Open & new']],
    ['pyLabel', ['one', 'two', 'three']],
    ['pxResults.pyLabel', ['one', 'two']],
    ['pxResults(2).pyLabel', ['two']],
    ['Groups(main).pyLabel', ['three']],
    ['Lines(1)', ['a']],
    ['Lines', ['a', 'b']],
    ['primary.pyStatusWork', ['Open & new']],
    ['primary.pyLabel', []], // only at the top of the page
    ['primary.*.pyLabel', ['one', 'two', 'three']],
    ['pyWorkPage.pyStatusWork', ['Open & new']],
    ['pyWorkPage.pyLabel', []],
    ['param.OrderID', ['O-1']],
    ['primary.OrderID', []],
    ['param.*', ['O-1']],
    ['page.count', ['1']],
    ['locals.count', ['1']],
    ['page.NodeName', []],
    ['event.NodeName', ['web-1']],
    ['NodeName', ['web-1']],
    ['py*.pyLabel', []],
    ['px*.py*', ['one', 'two']],
    ['Extra', ['e']],
  ])('%s', (reference, expected) => expect(found(reference)).toEqual(expected))
  it('are told from other text', () => {
    for (const s of ['a', '.a', 'a.b(1).c', 'param.*', 'D_Page.x', 'x-y']) expect(isReference(s), s).toBe(true)
    for (const s of ['', '.', 'a..b', 'a b', '12', '/a', 'a.', '"a"', 'a[1]', 'http://x']) expect(isReference(s), s).toBe(false)
  })
})
