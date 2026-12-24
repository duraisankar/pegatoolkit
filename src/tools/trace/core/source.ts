/** Opens a .zip or .xml as a stream of byte chunks plus a random-access Blob. */
import { FileError, inflate, listEntries, packedEntry, readBlob } from '#shared/core/zip.ts'

const MAX_XML = 2 ** 32 - 1 // offsets are Uint32

export interface Source {
  name: string
  size: number
  chunks: AsyncGenerator<Uint8Array<ArrayBuffer>>
  /** Complete only after `chunks` is drained. */
  blob: () => Blob
  unzipped: boolean
}

export async function openSource(file: Blob, fileName: string): Promise<Source> {
  const head = new DataView(await file.slice(0, 4).arrayBuffer())
  const magic = head.byteLength === 4 ? head.getUint32(0) : 0
  if (magic === 0x504b0304) return openZip(file)
  if (magic === 0x504b0506) throw new FileError('This zip file is empty.')
  if (magic >>> 16 === 0xfffe || magic >>> 16 === 0xfeff || magic >>> 16 === 0x3c00 || magic >>> 16 === 0x003c) {
    throw new FileError('This file is UTF-16. Save it as UTF-8 and open it again.')
  }
  checkSize(file.size)
  return { name: fileName, size: file.size, chunks: readBlob(file), blob: () => file, unzipped: false }
}

function checkSize(size: number) {
  if (size > MAX_XML) throw new FileError('This trace is over 4 GB, which is more than the viewer can index.')
}

export const NO_ROOM =
  'The browser has no room for the unzipped trace. Private windows hold a little under 2 GB; other windows need that much free disk space. You can also unzip the file yourself and open the XML, which needs no extra space.'

async function openZip(file: Blob): Promise<Source> {
  const entries = (await listEntries(file)).filter((e) => /\.xml$/i.test(e.name) && !e.name.startsWith('__MACOSX/'))
  if (entries.length === 0) throw new FileError('This zip has no XML file inside.')
  // Pega saves one trace per zip; if there are more files, the trace is the largest.
  const entry = entries.reduce((a, b) => (b.size > a.size ? b : a))
  checkSize(entry.size)
  const packed = await packedEntry(file, entry)
  const name = entry.name.split('/').pop()!
  if (entry.method === 0) return { name, size: packed.size, chunks: readBlob(packed), blob: () => packed, unzipped: false }

  // Deflate has no random access, so keep the unzipped bytes as a Blob. The
  // browser moves large blobs to its own temp storage and deletes them later.
  const parts: Blob[] = []
  async function* unzip() {
    for await (const chunk of inflate(packed, entry.size)) {
      parts.push(new Blob([chunk]))
      yield chunk
    }
    // A browser short of space drops blobs silently. Find out now, not mid-search.
    for (const part of parts) {
      await part.slice(-1).arrayBuffer().catch(() => {
        throw new FileError(NO_ROOM)
      })
    }
  }
  return { name, size: entry.size, chunks: unzip(), blob: () => new Blob(parts), unzipped: true }
}

/** Encoding from the XML declaration; UTF-8 when there is none. */
export function detectEncoding(first: Uint8Array): string {
  const head = String.fromCharCode(...first.subarray(0, 200))
  const label = /^(?:\xef\xbb\xbf)?\s*<\?xml[^>]*encoding=["']([\w.:-]+)["']/.exec(head)?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(label).encoding
  } catch {
    throw new FileError(`This trace uses an encoding the browser can't read: ${label}.`)
  }
}

export async function indexTrace(file: Blob, fileName: string, onProgress?: (read: number, size: number, events: number) => void) {
  const { Indexer } = await import('./indexer.ts')
  const source = await openSource(file, fileName)
  let indexer: InstanceType<typeof Indexer> | undefined
  let encoding = 'utf-8'
  let read = 0
  for await (const chunk of source.chunks) {
    indexer ??= new Indexer((encoding = detectEncoding(chunk)))
    indexer.push(chunk)
    read += chunk.length
    onProgress?.(read, source.size, indexer.count)
  }
  const index = indexer?.finish()
  if (!index?.count) throw new FileError('No trace events found. Is this a Pega Tracer file?')
  return { ...index, blob: source.blob(), unzipped: source.unzipped, fileName: source.name, encoding }
}
