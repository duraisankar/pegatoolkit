import { readStore } from '#shared/core/packed.ts'
import { download } from '#shared/ui/download.ts'
import { extract, lineOf } from '../core/extract.ts'
import type { Trace } from '../core/trace.ts'
import { app, UNREADABLE } from './state.svelte.ts'

/** Copies text, which may still have to be read. False when that failed. Only the window in use may do so, and the details can have their own. */
export async function copy(text: string | Promise<string>, win: Window & typeof globalThis = window): Promise<boolean> {
  let read: string
  try {
    read = await text
  } catch {
    app.error = UNREADABLE
    return false
  }
  try {
    await win.navigator.clipboard.writeText(read)
    return true
  } catch {
    app.error = 'The browser did not allow copying.'
    return false
  }
}

/** Saves a tree row and all it contains as a trace file. */
export async function save(t: Trace, row: number) {
  try {
    await readStore(t.store, t.offset[row], t.offset[row] + 1) // a failed download would say nothing
    download(await extract(t, row), `${t.fileName.replace(/\.(zip|xml)$/i, '')}-${lineOf(t, row)}.xml`)
  } catch {
    app.error = UNREADABLE
  }
}
