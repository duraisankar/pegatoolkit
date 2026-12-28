import { readStore, type Store } from '#shared/core/packed.ts'

/** Columns whose cells are string ids into `Trace.strings`. */
export const TEXT_COLUMNS = [
  'type', 'eventName', 'name', 'status', 'stepMethod', 'stepPage', 'step', 'thread', 'requestor',
  'interaction', 'ruleNo', 'ruleset', 'dxId', 'dxPath', 'node',
] as const // prettier-ignore
export type TextColumn = (typeof TEXT_COLUMNS)[number]

/** Problems, `corrupt` for an event without its end, and which pages an event has. */
export const Flag = { warn: 1, fail: 2, exception: 4, messages: 8, corrupt: 16, unmatched: 32, primary: 64, param: 128, locals: 256 } as const

/** Elements that hold the messages of the page they are in. */
export const MESSAGE_TAGS = ['PZ__ERROR', 'PZ__']

/** An immutable index of one trace file. Event bytes stay in `store`. */
export interface Trace extends Tree {
  fileName: string
  encoding: string
  /** The XML itself: the user's file, or a packed copy of what was in the zip. */
  store: Store
  count: number
  strings: string[]
  text: Record<TextColumn, Uint32Array<ArrayBuffer>>
  offset: Uint32Array<ArrayBuffer>
  length: Uint32Array<ArrayBuffer>
  /** 1-based Sequence from the file, or 0 when absent. */
  line: Int32Array<ArrayBuffer>
  /** Epoch ms, NaN when absent. */
  time: Float64Array<ArrayBuffer>
  /** Seconds, -1 when absent. */
  elapsed: Float64Array<ArrayBuffer>
  /** Index into EVENT_TYPES. */
  typeIndex: Uint8Array<ArrayBuffer>
  /** SINGLE, BEGIN or END. */
  kind: Uint8Array<ArrayBuffer>
  flags: Uint16Array<ArrayBuffer>
  hasDxApi: boolean
}

export interface Tree {
  /** Begin event that contains this event, or -1. */
  parent: Int32Array<ArrayBuffer>
  /** The matching end of a begin event and vice versa, or -1. */
  partner: Int32Array<ArrayBuffer>
  firstChild: Int32Array<ArrayBuffer>
  nextSibling: Int32Array<ArrayBuffer>
  /** First top-level event, or -1. */
  firstRoot: number
  depth: Uint32Array<ArrayBuffer>
  /** Seconds, NaN when unknown. Own time can be below zero, as Pega's times are rounded. For pairs, both live on the end event. */
  own: Float64Array<ArrayBuffer>
  children: Float64Array<ArrayBuffer>
}

/** The arrays of an index, which are nearly all of its size: to move them from a worker, or to release them. */
export const arraysOf = (t: Trace) => [...Object.values(t), ...Object.values(t.text)].filter((v): v is ArrayBufferView<ArrayBuffer> => ArrayBuffer.isView(v))

export async function readEvent(trace: Trace, i: number): Promise<string> {
  const from = trace.offset[i]
  const bytes = await readStore(trace.store, from, from + trace.length[i])
  return new TextDecoder(trace.encoding).decode(bytes)
}
