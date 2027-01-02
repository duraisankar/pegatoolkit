/** From a text or file to its Base64, or back. */
import { FileError, listEntries, readBlob } from '#shared/core/zip.ts'
import { Decoder, type Ended } from './decode.ts'
import { type Bytes, Encoder, type Form } from './encode.ts'
import { type Look, Looker, viewOf } from './look.ts'

/** Files are read in parts, but what is made from them takes room too. */
export const LARGEST = 500e6
/** Bytes of a result that are shown. All of it can be saved. */
export const SHOWN = 200_000

/** A result: all of it to copy and save, and its start to show. */
export interface Made {
  blob: Blob
  start: Bytes
}
export interface Encoded {
  is: 'encoded'
  /** Bytes that were read. */
  read: number
  made: Made
}
export interface Decoded extends Ended {
  is: 'decoded'
  made: Made
  look: Look
}
export type Result = Encoded | Decoded
/** What to do with the input. */
export type Task = { to: 'encode'; form: Form; type: string } | { to: 'decode' }

/** Puts a result together. Each part goes into a blob, which the browser can keep outside the memory of the page. */
class Maker {
  #parts: Blob[] = []
  #start = new Uint8Array(SHOWN)
  #size = 0
  push(bytes: Bytes) {
    if (this.#size < SHOWN) this.#start.set(bytes.subarray(0, SHOWN - this.#size), this.#size)
    this.#size += bytes.length
    this.#parts.push(new Blob([bytes]))
  }
  end = (): Made => ({ blob: new Blob(this.#parts), start: this.#start.slice(0, this.#size) })
}

/** Takes the input in parts and then gives the result. */
function start(task: Task): { push: (bytes: Uint8Array) => void; end: () => Result; over: () => boolean } {
  const maker = new Maker()
  if (task.to === 'encode') {
    let read = 0
    const encoder = new Encoder(task.form, task.type, (b) => maker.push(b))
    return {
      push: (bytes) => ((read += bytes.length), encoder.push(bytes)),
      end: () => (encoder.end(), { is: 'encoded', read, made: maker.end() }),
      over: () => false,
    }
  }
  const looker = new Looker()
  const decoder = new Decoder((b) => (maker.push(b), looker.push(b)))
  return {
    push: (bytes) => decoder.push(bytes),
    end: () => ({ is: 'decoded', ...decoder.end(), look: looker.end(), made: maker.end() }),
    over: () => decoder.wrong,
  }
}

/** A text that is short enough to do with every change. */
export function convertText(text: string, task: Task): Result {
  const job = start(task)
  job.push(new TextEncoder().encode(text))
  return job.end()
}

/** The bytes of a file with Base64 as ASCII. Editors can put a mark at its start, and PowerShell writes UTF-16. */
async function* asAscii(file: Blob) {
  const mark = new Uint8Array(await file.slice(0, 3).arrayBuffer())
  const wide = mark[0] === 0xff && mark[1] === 0xfe ? 'utf-16le' : mark[0] === 0xfe && mark[1] === 0xff ? 'utf-16be' : null
  if (!wide) return yield* readBlob(mark[0] === 0xef && mark[1] === 0xbb && mark[2] === 0xbf ? file.slice(3) : file)
  const [decoder, encoder] = [new TextDecoder(wide), new TextEncoder()]
  for await (const chunk of readBlob(file)) yield encoder.encode(decoder.decode(chunk, { stream: true }))
  yield encoder.encode(decoder.decode())
}

export async function convertFile(file: Blob, task: Task, onProgress?: (read: number) => void): Promise<Result> {
  if (file.size === 0) throw new FileError('This file is empty.')
  if (file.size > LARGEST) throw new FileError(`This file has ${Math.ceil(file.size / 1e6).toLocaleString('en')} MB, and up to ${LARGEST / 1e6} MB can be opened.`)
  const job = start(task)
  let read = 0
  for await (const chunk of task.to === 'encode' ? readBlob(file) : asAscii(file)) {
    job.push(chunk)
    if (job.over()) break
    onProgress?.(Math.min(file.size, (read += chunk.length)))
  }
  return job.end()
}

/** The start of a file, for `looksEncoded`. */
export async function peek(file: Blob): Promise<string> {
  let text = ''
  for await (const chunk of asAscii(file.slice(0, PEEK))) text += new TextDecoder('latin1').decode(chunk)
  return text
}

/** Characters from which a text is taken for Base64: shorter ones are too often a word. */
const LEAST = 8
/** How much of the start `looksEncoded` needs. */
export const PEEK = 4096

/**
 * Whether this is probably Base64 already, by its start: it decodes without a
 * complaint to a text or a known kind of file. Only a guess, so whoever goes
 * by it has to say so.
 */
export function looksEncoded(text: string, cut = text.length > PEEK): boolean {
  let start = text.slice(0, PEEK)
  // Whole groups, so that the cut is not taken for a mistake.
  if (cut) while (start && start.replace(/^\s*data:[^,]*,/i, '').replace(/\s/g, '').length % 4) start = start.slice(0, -1)
  if (start.trim().length < LEAST) return false
  const looker = new Looker()
  const decoder = new Decoder((b) => looker.push(b))
  decoder.push(new TextEncoder().encode(start))
  const { problem, notes, type, block } = decoder.end()
  if (problem) return false
  if (type !== null || block !== null) return true
  const look = looker.end(cut)
  return !notes.length && (look.kind !== null || viewOf(look) !== 'hex')
}

/** What tells apart the files that are a zip inside. */
const INSIDE: [name: string, ending: string][] = [
  ['word/document.xml', 'docx'],
  ['xl/workbook.xml', 'xlsx'],
  ['ppt/presentation.xml', 'pptx'],
  ['META-INF/MANIFEST.MF', 'jar'],
]
/** The ending for the name of a decoded file. A damaged zip is only a zip. */
export async function endingOf({ made, look }: Decoded): Promise<string> {
  if (look.kind?.ending === 'zip') {
    const names: string[] = await listEntries(made.blob).then((all) => all.map((e) => e.name), () => []) // prettier-ignore
    return INSIDE.find(([name]) => names.includes(name))?.[1] ?? 'zip'
  }
  return look.kind?.ending ?? (viewOf(look) === 'hex' ? 'bin' : 'txt')
}
