import type { Decoded, Encoded, Task } from '#tools/base64/core/convert.ts'
import { convertFile, convertText } from '#tools/base64/core/convert.ts'

/** The same numbers each run, from 0 to 1. */
export function random(seed: number) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const upTo = (n: number) => Math.floor(next() * (n + 1))
  return { next, upTo, pick: <T>(from: readonly T[]) => from[Math.floor(next() * from.length)], bytes: (n: number) => Uint8Array.from({ length: n }, () => upTo(255)) }
}

export const bytesOf = async (r: Encoded | Decoded) => Buffer.from(await r.made.blob.arrayBuffer())
export const textOf = async (r: Encoded | Decoded) => (await bytesOf(r)).toString()
export const decode = (text: string) => convertText(text, { to: 'decode' }) as Decoded
export const decodeFile = async (...parts: BlobPart[]) => (await convertFile(new Blob(parts), { to: 'decode' })) as Decoded
export const encodeFile = async (bytes: BlobPart, form: Extract<Task, { to: 'encode' }>['form'] = 'standard', type = '') => (await convertFile(new Blob([bytes]), { to: 'encode', form, type })) as Encoded
