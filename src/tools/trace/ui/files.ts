import { MAX_COPY } from '#shared/core/copying.ts'
import { explain } from '#shared/core/failure.ts'
import { readStore } from '#shared/core/packed.ts'
import { WorkerClient } from '#shared/core/worker.ts'
import { download } from '#shared/ui/download.ts'
import { dataInput, overviewText } from '../core/ai-text.ts'
import { extract, lineOf, toXml } from '../core/extract.ts'
import type { Trace } from '../core/trace.ts'
import type { Calls } from '../workers/data.worker.ts'
import DataWorker from '../workers/data.worker.ts?worker'
import { app, FAILURES } from './state.svelte.ts'

/** Copies text, which may still have to be read. False when that failed. Only the window in use may do so, and the details can have their own. */
export async function copy(text: string | Promise<string>, win: Window & typeof globalThis = window): Promise<boolean> {
  let read: string
  try {
    read = await text
  } catch (e) {
    app.error = explain(e as Error, FAILURES)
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

const baseName = (t: Trace) => t.fileName.replace(/\.(zip|xml)$/i, '')

/** Saves a tree row and all it contains as a trace file. */
export async function save(t: Trace, row: number) {
  const name = `${baseName(t)}-${lineOf(t, row)}.xml`
  try {
    const made = await extract(t, row)
    await readStore(t.store, 0, 1) // a failed download would say nothing
    download(made, name)
  } catch (e) {
    app.error = explain(e as Error, FAILURES)
  }
}

/** The events that the view lists as text for an AI assistant, with all their data. */
async function aiText(t: Trace, max?: number): Promise<Blob> {
  const overview = overviewText(t, app.listed)
  const client = new WorkerClient<Calls>(new DataWorker())
  try {
    return new Blob([overview, await client.ask('data', dataInput(t, app.listed), max)], { type: 'text/plain' })
  } finally {
    client.close()
  }
}

/** Saves that text. As .txt, which opens everywhere and can be attached to a chat. */
export async function saveForAi(t: Trace) {
  const name = `${baseName(t)}${app.listed.includes(0) ? '-filtered' : ''}.txt`
  try {
    download(await aiText(t), name)
  } catch (e) {
    app.error = explain(e as Error, FAILURES)
  }
}

/** Copies that text. */
export const copyForAi = (t: Trace) => copy(aiText(t, MAX_COPY).then((blob) => blob.text()))

/** Copies the events that the view lists, as they are in the file. */
export const copyListed = (t: Trace) => copy(toXml(t, app.listed))
