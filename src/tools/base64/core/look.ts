/** What bytes are, as far as they tell, and how they are shown. */
import type { Bytes } from './encode.ts'

export type Encoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252'
export type View = Encoding | 'hex'
/** What the user chooses from. */
export const VIEWS: [View, name: string][] = [['utf-8', 'UTF-8'], ['utf-16le', 'UTF-16 LE'], ['utf-16be', 'UTF-16 BE'], ['windows-1252', 'Windows-1252'], ['hex', 'Hex']] // prettier-ignore
export const nameOf = (view: View) => VIEWS.find(([v]) => v === view)![1]

/** A kind of file that is known by how it starts. */
export interface Kind {
  name: string
  ending: string
}
const KINDS: [start: RegExp, name: string, ending: string][] = [
  [/^%PDF-/, 'PDF', 'pdf'],
  [/^\x89PNG\r\n\x1a\n/, 'PNG picture', 'png'],
  [/^\xff\xd8\xff/, 'JPEG picture', 'jpg'],
  [/^GIF8[79]a/, 'GIF picture', 'gif'],
  [/^RIFF[^]{4}WEBP/, 'WebP picture', 'webp'],
  [/^(?:II\*\0|MM\0\*)/, 'TIFF picture', 'tif'],
  // Also what Word and Excel files, and Java archives, are inside.
  [/^PK\x03\x04/, 'zip or Office file', 'zip'],
  [/^\x1f\x8b\x08/, 'gzip file', 'gz'],
]

export interface Look {
  kind: Kind | null
  /** What a mark at the start says. */
  mark: Exclude<Encoding, 'windows-1252'> | null
  /** Whether all of it is UTF-8. */
  utf8: boolean
  /** Whether it has control characters that a text does not have. */
  control: boolean
}

/** Looks at bytes as they come. */
export class Looker {
  #start: number[] = []
  #decoder = new TextDecoder('utf-8', { fatal: true })
  #utf8 = true
  #control = false

  push(bytes: Uint8Array) {
    for (let i = 0; this.#start.length < 16 && i < bytes.length; i++) this.#start.push(bytes[i])
    if (!this.#control) this.#control = bytes.some((b) => b < 32 && b !== 9 && b !== 10 && b !== 12 && b !== 13 && b !== 27)
    this.#check(() => this.#decoder.decode(bytes, { stream: true }))
  }
  /** `cut` when more would follow, so that half a character at the end is fine. */
  end(cut = false): Look {
    if (!cut) this.#check(() => this.#decoder.decode())
    const start = String.fromCharCode(...this.#start)
    const found = KINDS.find(([begins]) => begins.test(start))
    return {
      kind: found ? { name: found[1], ending: found[2] } : null,
      mark: start.startsWith('\xef\xbb\xbf') ? 'utf-8' : start.startsWith('\xff\xfe') ? 'utf-16le' : start.startsWith('\xfe\xff') ? 'utf-16be' : null,
      utf8: this.#utf8,
      control: this.#control,
    }
  }
  #check(decode: () => void) {
    if (!this.#utf8) return
    try {
      decode()
    } catch {
      this.#utf8 = false
    }
  }
}

/** How they are shown unless the user chooses: as text only when they are surely that. */
export function viewOf({ kind, mark, utf8, control }: Look): View {
  if (kind) return 'hex'
  if (mark && mark !== 'utf-8') return mark
  return utf8 && !control ? 'utf-8' : 'hex'
}

/** Bytes on a line of hex, and the characters that such a line takes. */
const WIDE = 16
const LINE = 78
const two = (n: number) => n.toString(16).padStart(2, '0')
function hex(bytes: Uint8Array): string {
  const lines: string[] = []
  for (let at = 0; at < bytes.length; at += WIDE) {
    const row = Array.from(bytes.subarray(at, at + WIDE))
    const signs = row.map((b) => (b > 31 && b < 127 ? String.fromCharCode(b) : '.')).join('')
    lines.push(`${at.toString(16).padStart(8, '0')}  ${row.map(two).join(' ').padEnd(WIDE * 3 - 1)}  ${signs}`)
  }
  return lines.join('\n')
}

/** The bytes in words. A mark at the start is not a part of the text. `cut` when more follow: half a character at the end is then left out. */
export const show = (bytes: Uint8Array, view: View, cut = false) => (view === 'hex' ? hex(bytes) : new TextDecoder(view).decode(bytes, { stream: cut }))
/** About how long that is, before it is made. */
export const lengthOf = (size: number, view: View) => (view === 'hex' ? Math.ceil(size / WIDE) * LINE : size)

/** Whether the bytes fit an encoding that the user chose. Otherwise some are shown as �. */
export function fits(bytes: Bytes, view: View, cut = false): boolean {
  if (view === 'hex') return true
  try {
    new TextDecoder(view, { fatal: true }).decode(bytes, { stream: cut })
    return true
  } catch {
    return false
  }
}
