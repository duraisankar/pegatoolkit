import { download } from '#shared/ui/download.ts'
import { extract, lineOf } from '../core/extract.ts'
import type { Trace } from '../core/trace.ts'
import { app, unreadable } from './state.svelte.ts'

/** Copies text, which may still have to be read. False when that failed. */
export async function copy(t: Trace, text: string | Promise<string>): Promise<boolean> {
  let read = true
  const blob = Promise.resolve(text).then((s) => new Blob([s], { type: 'text/plain' }), (e) => ((read = false), Promise.reject(e))) // prettier-ignore
  try {
    // Given as a promise, since Safari allows a copy only in the click itself and the XML is still to be read.
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
    return true
  } catch {
    app.error = read ? 'The browser did not allow copying.' : unreadable(t)
    return false
  }
}

/** Saves a tree row and all it contains as a trace file. */
export async function save(t: Trace, row: number) {
  try {
    await t.blob.slice(t.offset[row], t.offset[row] + 1).arrayBuffer() // a failed download would say nothing
  } catch {
    app.error = unreadable(t)
    return
  }
  download(extract(t, row), `${t.fileName.replace(/\.(zip|xml)$/i, '')}-${lineOf(t, row)}.xml`)
}
