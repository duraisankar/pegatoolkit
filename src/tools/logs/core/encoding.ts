/**
 * Everything that reads a log expects UTF-8. Servers on Windows may write
 * Windows-1252 or UTF-16, so such text is changed into it while it is read.
 */
import { release } from '#shared/core/release.ts'

type Bytes = Uint8Array<ArrayBuffer>

const encoder = new TextEncoder()
/** The bytes from 128 to 159 in Windows-1252. Written out, as Node decodes them wrongly. Those after are the same as in Unicode. */
const SIGNS = '€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ'
/** What each byte from 128 on means, as UTF-8. */
const WINDOWS = Array.from({ length: 128 }, (_, i) => encoder.encode(SIGNS[i] ?? String.fromCharCode(i + 128)))

/** Where the first byte is that is not ASCII, or the length. Four at a time, as most logs have none. */
function plainUpTo(b: Bytes): number {
  let i = 0
  while (i < b.length && (b.byteOffset + i) % 4 !== 0) if (b[i++] > 127) return i - 1
  const words = new Uint32Array(b.buffer, b.byteOffset + i, (b.length - i) >> 2)
  let w = 0
  while (w < words.length && (words[w] & 0x80808080) === 0) w++
  for (i += w * 4; i < b.length; i++) if (b[i] > 127) return i
  return b.length
}

/** Bytes of the UTF-8 character that starts here, 0 when there is none, or -1 when the bytes end inside it. */
function sizeAt(b: Bytes, i: number): number {
  const first = b[i]
  if (first < 0x80) return 1
  const size = first < 0xc2 || first > 0xf4 ? 0 : first < 0xe0 ? 2 : first < 0xf0 ? 3 : 4
  for (let k = 1; k < size; k++) {
    if (i + k >= b.length) return -1
    // Some characters could be written in more bytes than they need, which is not allowed.
    const from = k > 1 ? 0x80 : first === 0xe0 ? 0xa0 : first === 0xf0 ? 0x90 : 0x80
    const to = k > 1 ? 0xbf : first === 0xed ? 0x9f : first === 0xf4 ? 0x8f : 0xbf
    if (b[i + k] < from || b[i + k] > to) return 0
  }
  return size
}

/** Text with each byte that is not UTF-8 read as Windows-1252. What is UTF-8 stays as it is, and is not copied. */
async function* repaired(chunks: AsyncIterable<Bytes>): AsyncGenerator<Bytes> {
  let rest: Bytes = new Uint8Array(0) // the start of a character that goes on in the next chunk
  function* repair(b: Bytes, last: boolean): Generator<Bytes> {
    let end = b.length
    const wrong: number[] = []
    for (let i = plainUpTo(b); i < b.length; ) {
      const size = sizeAt(b, i)
      if (size < 0 && !last) {
        end = i
        break
      }
      if (size <= 0) wrong.push(i)
      i += Math.max(1, size)
    }
    rest = b.slice(end)
    if (wrong.length === 0) {
      if (end > 0) yield b.subarray(0, end)
      return
    }
    const out = new Uint8Array(end + wrong.length * 2) // none takes more than three bytes
    let [from, to] = [0, 0]
    for (const i of wrong) {
      out.set(b.subarray(from, i), to)
      to += i - from
      out.set(WINDOWS[b[i] - 128], to)
      to += WINDOWS[b[i] - 128].length
      from = i + 1
    }
    out.set(b.subarray(from, end), to)
    yield out.subarray(0, to + end - from)
    release(out)
  }
  for await (const chunk of chunks) {
    if (rest.length === 0) {
      yield* repair(chunk, false)
      continue
    }
    const joined = new Uint8Array(rest.length + chunk.length)
    joined.set(rest)
    joined.set(chunk, rest.length)
    yield* repair(joined, false)
    release(joined)
  }
  if (rest.length > 0) yield* repair(rest, true)
}

/** The chunks of a text file as UTF-8. */
export async function* toUtf8(chunks: AsyncIterable<Bytes>, first: Uint8Array): AsyncGenerator<Bytes> {
  const wide = first[0] === 0xff && first[1] === 0xfe ? 'utf-16le' : first[0] === 0xfe && first[1] === 0xff ? 'utf-16be' : null
  if (!wide) return yield* repaired(chunks)
  const decoder = new TextDecoder(wide)
  for await (const chunk of chunks) yield encoder.encode(decoder.decode(chunk, { stream: true }))
  const end = decoder.decode()
  if (end) yield encoder.encode(end)
}
