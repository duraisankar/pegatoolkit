import { grow, Interner, NULL_ID } from '#shared/core/interner.ts'
import { EVENT_TYPES, eventTypeIndex, pairKind } from './event-types.ts'
import { F, type RawEvent, Scanner } from './scanner.ts'
import { Flag, TEXT_COLUMNS, type TextColumn, type Trace } from './trace.ts'
import { buildTree } from './tree.ts'
import { unescapeXml } from './xml-text.ts'

type Columns = Pick<Trace, 'offset' | 'length' | 'line' | 'time' | 'elapsed' | 'typeIndex' | 'kind' | 'flags'>

/** Turns XML bytes into a Trace. Field rules ported from TraceEvent*.java. */
export class Indexer {
  count = 0
  #strings: Interner
  #scanner = new Scanner((e) => this.#add(e))
  #capacity = 1 << 14
  #c: Columns = {
    offset: new Uint32Array(this.#capacity),
    length: new Uint32Array(this.#capacity),
    line: new Int32Array(this.#capacity),
    time: new Float64Array(this.#capacity),
    elapsed: new Float64Array(this.#capacity),
    typeIndex: new Uint8Array(this.#capacity),
    kind: new Uint8Array(this.#capacity),
    flags: new Uint16Array(this.#capacity),
  }
  #text = Object.fromEntries(TEXT_COLUMNS.map((k) => [k, new Uint32Array(this.#capacity)])) as Trace['text']
  #hasDxApi = false

  constructor(encoding: string) {
    this.#strings = new Interner(encoding, unescapeXml)
  }

  push(chunk: Uint8Array) {
    this.#scanner.push(chunk)
  }

  finish(): Omit<Trace, 'store' | 'fileName' | 'encoding'> {
    this.#scanner.finish()
    const n = this.count
    const cut = <T extends Record<string, { slice(a: number, b: number): unknown }>>(o: T) =>
      Object.fromEntries(Object.entries(o).map(([k, a]) => [k, a.slice(0, n)])) as T
    const base = {
      ...cut(this.#c as never) as Columns,
      text: cut(this.#text),
      count: n,
      strings: this.#strings.strings,
      hasDxApi: this.#hasDxApi,
    }
    return { ...base, ...buildTree(base) }
  }

  #add(e: RawEvent) {
    const i = this.count++
    if (i === this.#capacity) this.#grow()
    const { at, buf } = e
    const S = this.#strings
    const has = (f: number) => at[f * 2] >= 0
    const id = (f: number) => (has(f) ? S.bytes(buf, at[f * 2], at[f * 2 + 1]) : NULL_ID)
    /** First of these fields that is present, even when empty. */
    const first = (...fs: number[]) => {
      for (const f of fs) if (has(f)) return id(f)
      return NULL_ID
    }
    const c = this.#c
    const set = (k: TextColumn, v: number) => (this.#text[k][i] = v)
    const str = S.strings

    c.offset[i] = e.offset
    c.length[i] = e.length
    c.line[i] = has(F.Sequence) ? int(buf, at[F.Sequence * 2], at[F.Sequence * 2 + 1]) + 1 : 0
    c.time[i] = has(F.DateTime) ? pegaTime(buf, at[F.DateTime * 2]) : NaN

    const eventName = id(F.EventName)
    const rawType = id(F.EventType)
    // Data Flow events may leave EventType empty and only set EventName.
    const typeIndex = eventTypeIndex(str[rawType] || str[eventName])
    const type = EVENT_TYPES[typeIndex]
    const special = type.special
    c.typeIndex[i] = typeIndex
    set('type', typeIndex > 0 ? S.string(type.name) : rawType > 1 ? rawType : S.string(type.name))

    set('thread', id(F.ThreadName))
    set('requestor', id(F.RequestorID))
    set('interaction', id(F.Interaction))
    set('dxId', id(F.DxAPIInteractionId))
    set('dxPath', id(F.DxAPIPathInfo))
    set('node', id(F.NodeName))
    if (str[this.#text.dxId[i]] !== '') this.#hasDxApi = true

    let elapsed = has(F.Elapsed) ? num(buf, at[F.Elapsed * 2], at[F.Elapsed * 2 + 1]) : -1
    let flags = (e.hasMessages ? Flag.messages : 0) | (e.truncated ? Flag.corrupt : 0) | e.pages
    let method = NULL_ID
    let page = NULL_ID
    let step = NULL_ID
    let status = NULL_ID
    let ruleNo = NULL_ID
    let ruleset = NULL_ID
    let name = NULL_ID
    let shownEventName = eventName

    if (special === 'interaction') {
      if (has(F.InteractionBytes)) status = S.string(str[id(F.InteractionBytes)] + '(b)')
      name = id(F.InteractionQueryParam)
    } else if (special === 'alert') {
      status = rawType
      name = id(F.AlertLabel)
      elapsed = -1
    } else {
      ruleNo = first(F.ActivityNumber, F.optActivityNumber)
      method = first(F.StepMethod, F.DBTSQLOperation)
      page = first(F.PrimaryPageName, F.StepPageName, F.DBTTableName)
      step = id(F.StepNumber)
      status = first(F.mStepStatus, F.WhenStatus, F.DBTSize)
      ruleset = this.#ruleset(id(F.rsname), id(F.rsvers))

      if (special === 'asyncLoad') {
        elapsed = -1
        ruleNo = step = NULL_ID
        if (str[eventName] === 'AsyncTracerEnd') {
          method = page = status = NULL_ID
          shownEventName = S.string('End of trace')
        } else {
          method = eventName
          shownEventName = rawType
          page = id(F.ADPLoadPageName)
          const key = id(F.BGTracerKey)
          if (key !== NULL_ID) name = S.string(dataPageName(afterSpace(str[key])))
        }
      } else if (special === 'db') {
        ruleset = NULL_ID
        name = id(F.DBTNote)
        if (str[name] === '') {
          name = id(F.DBTHighLevelOp)
          if (str[name] === 'root') name = NULL_ID
        }
      } else if (special === 'log') {
        ruleset = NULL_ID
        name = first(F.EventKey, F.InstanceName)
      } else {
        name = this.#ruleName(first(F.EventKey, F.InstanceName), has(F.inskey), id(F.keyname), special === 'dataPage')
        if (special === 'action') {
          const target = str[id(F.ActionTargetPageName)] || str[page]
          const source = str[id(F.ActionSourcePageName)]
          if (source) page = S.string(`${target} ← ${source}`)
          else if (target) page = S.string(target)
        }
      }
      flags |= statusFlag(str[status])
    }

    c.kind[i] = pairKind(type, str[eventName], str[method])
    c.elapsed[i] = elapsed < 0 ? -1 : elapsed / 1000
    c.flags[i] = flags
    set('eventName', shownEventName)
    set('name', name)
    set('status', status)
    set('stepMethod', method)
    set('stepPage', page)
    set('step', step)
    set('ruleNo', ruleNo)
    set('ruleset', ruleset)
  }

  #ruleset(name: number, version: number): number {
    const str = this.#strings.strings
    if (str[version] === '') return name
    return this.#strings.string(`${str[name]} ${str[version]}`.trim())
  }

  #ruleName(key: number, hasInsKey: boolean, keyName: number, dataPage: boolean): number {
    const S = this.#strings
    const s = S.strings[key]
    if (s === '') return key
    if (s.includes(' GMT') && hasInsKey) {
      if (keyName === NULL_ID) return key
      return dataPage ? S.string(dataPageName(afterSpace(S.strings[keyName]))) : keyName
    }
    // "Rule-Obj-Class.Key" style handles are already readable.
    if (/^rule-/i.test(s) && s.includes('.')) return key
    return S.string(afterSpace(s))
  }

  #grow() {
    this.#capacity *= 2
    for (const o of [this.#c, this.#text] as Record<string, Uint32Array>[]) {
      for (const k in o) o[k] = grow(o[k], this.#capacity)
    }
  }
}

/** "CLASS NAME ..." keys show without their class; keys without a space as they are. */
export function afterSpace(s: string): string {
  return s.slice(s.indexOf(' ') + 1)
}

/** D_Page#timestamp[params] -> D_Page[params] */
export function dataPageName(s: string): string {
  if (!/^(D_|DECLARE_)/.test(s)) return s
  const hash = s.indexOf('#')
  if (hash < 0) return s
  const bracket = s.indexOf('[')
  return s.slice(0, hash) + (bracket >= 0 ? s.slice(bracket) : '')
}

function statusFlag(status: string): number {
  if (status === '') return 0
  const s = status.toUpperCase()
  return s.includes('WARN') ? Flag.warn : s.includes('FAIL') ? Flag.fail : s.includes('EXCEPTION') ? Flag.exception : 0
}

function int(b: Uint8Array, s: number, e: number): number {
  let v = 0
  for (let i = s; i < e; i++) {
    const d = b[i] - 48
    if (d < 0 || d > 9) return -1
    v = v * 10 + d
  }
  return e > s ? v : -1
}

function num(b: Uint8Array, s: number, e: number): number {
  const v = int(b, s, e)
  if (v >= 0 || e <= s) return v
  const f = Number(String.fromCharCode(...b.subarray(s, Math.min(e, s + 40))))
  return Number.isFinite(f) ? f : -1
}

/** 20261222T133225.879 GMT */
function pegaTime(b: Uint8Array, s: number): number {
  const d = (at: number, len: number) => int(b, s + at, s + at + len)
  const day = d(0, 8)
  const clock = d(9, 6)
  if (day < 0 || clock < 0) return NaN
  return Date.UTC(
    Math.floor(day / 10000), (Math.floor(day / 100) % 100) - 1, day % 100,
    Math.floor(clock / 10000), Math.floor(clock / 100) % 100, clock % 100, Math.max(0, d(16, 3)),
  ) // prettier-ignore
}
