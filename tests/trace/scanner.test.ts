import { describe, expect, it } from 'vitest'
import { Flag } from '#tools/trace/core/trace.ts'
import { ev, index, step } from './helpers.ts'

const slices = (xml: string[]) => {
  const { t, bytes } = index(xml)
  return Array.from({ length: t.count }, (_, i) => new TextDecoder().decode(bytes.subarray(t.offset[i], t.offset[i] + t.length[i])))
}

describe('event boundaries', () => {
  const nested = ev('Debug', 'x', {}, '', '<Page><TraceEvent\t>true</TraceEvent></Page>')
  const lookalike = ev('Debug', 'x', {}, '', '<TraceEventActStartTime>1</TraceEventActStartTime>')
  const cdata = ev('Debug', 'x', {}, '', '<A><![CDATA[</TraceEvent> <TraceEvent> ]]]></A><!-- </TraceEvent> -->')
  const attr = ev('Debug', 'x', {}, 'name="a > b" inskey=\'q\'')

  it('returns each event exactly, whatever is nested inside', () => {
    const all = [nested, lookalike, cdata, attr, '<TraceEvent/>', step('Begin', 1)]
    expect(slices(all)).toEqual(all)
  })

  it('gives the same index for every chunk size', () => {
    const xml = ['<?xml version="1.0"?>\n', nested, cdata, ev('Alert', 'PEGA0001', { AlertLabel: 'naïve €' }), attr, step('Begin', 1), step('End', 1, { Elapsed: 12 })]
    const whole = index(xml).t
    for (let size = 1; size < 400; size++) expect(index(xml, size).t).toEqual(whole)
  })

  it('keeps later events intact after malformed ones', () => {
    const { t, get } = index([ev('Debug', 'x', {}, '', '<a><b></a> 1 < 2 <c>'), ev('Flow', 'ok', { EventKey: 'A B' })])
    expect(t.count).toBe(2)
    expect(get('type', 1)).toBe('Flow')
    expect(get('name', 1)).toBe('B')
  })

  it('keeps a truncated last event and flags it', () => {
    const { t } = index('<tracelog>' + step('Begin', 1) + '<TraceEvent><EventType>Fl')
    expect(t.count).toBe(2)
    expect(t.flags[1] & Flag.corrupt).toBeTruthy()
  })

  it('finds nothing in unrelated XML', () => {
    expect(index('<root><TraceEvents>1</TraceEvents></root>').t.count).toBe(0)
  })
})

describe('fields', () => {
  it('reads only direct children', () => {
    const { get } = index([ev('Flow', 'x', {}, '', '<Page><StepMethod>inner</StepMethod><Elapsed>9</Elapsed></Page>')])
    expect(get('stepMethod', 0)).toBe('')
  })
  it('decodes entities and merges equal spellings', () => {
    const { t, get } = index([ev('DB Query', 'x', { DBTNote: 'a &amp; b &#x20AC;' }), ev('DB Query', 'x', { DBTNote: 'a &#38; b €' })])
    expect(get('name', 0)).toBe('a & b €')
    expect(t.text.name[0]).toBe(t.text.name[1])
  })
  it('spots page messages only on the primary page', () => {
    const page = (tag: string) => `<${tag}><pagedata><PZ__ERROR>x</PZ__ERROR></pagedata></${tag}>`
    const { t } = index([ev('Flow', 'x', {}, '', page('PrimaryPageContent')), ev('Flow', 'x', {}, '', page('NamedPages'))])
    expect([...t.flags].map((f) => f & Flag.messages)).toEqual([Flag.messages, 0])
  })
  it('marks which pages an event has', () => {
    const page = (tag: string) => `<${tag}><pagedata><A>x</A></pagedata></${tag}>`
    const { t } = index([
      ev('Flow', 'x', {}, '', page('PrimaryPageContent') + page('ParameterPageContent') + page('LocalVariables')),
      ev('Flow', 'x', {}, '', page('ParameterPageContent')),
      ev('Flow', 'x', {}, '', '<PrimaryPageContent/>' + `<NamedPages>${page('PrimaryPageContent')}</NamedPages>`),
    ])
    expect([...t.flags].map((f) => f & (Flag.primary | Flag.param | Flag.locals))).toEqual([Flag.primary | Flag.param | Flag.locals, Flag.param, 0])
  })
  it('parses Pega timestamps', () => {
    const { t } = index([ev('Flow', 'x', { DateTime: '20261222T133225.879 GMT' }), ev('Flow', 'x')])
    expect(new Date(t.time[0]).toISOString()).toBe('2026-12-22T13:32:25.879Z')
    expect(t.time[1]).toBeNaN()
  })
})
