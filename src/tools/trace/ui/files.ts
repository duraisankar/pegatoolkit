import { MAX_COPY } from '#shared/core/copying.ts'
import { explain } from '#shared/core/failure.ts'
import { readStore } from '#shared/core/packed.ts'
import { WorkerClient } from '#shared/core/worker.ts'
import { copy as copyText } from '#shared/ui/copy.ts'
import { download } from '#shared/ui/download.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { dataInput, overviewText } from '../core/ai-text.ts'
import { extract, lineOf, toXml } from '../core/extract.ts'
import type { Trace } from '../core/trace.ts'
import type { Calls } from '../workers/data.worker.ts'
import DataWorker from '../workers/data.worker.ts?worker'
import { app, FAILURES } from './state.svelte.ts'

/** Copies text, which may still have to be read. `what` completes "Copied …". Only the window in use may do so, and the details can have their own. */
export const copy = (what: string, make: () => string | Promise<string>, win?: Window) => copyText(what, make, FAILURES, win)

const baseName = (t: Trace) => t.fileName.replace(/\.(zip|xml)$/i, '')

/** Saves a tree row and all it contains as a trace file. */
export async function save(t: Trace, row: number) {
  const name = `${baseName(t)}-${lineOf(t, row)}.xml`
  notices.drop('save')
  try {
    const made = await extract(t, row)
    await readStore(t.store, 0, 1) // a failed download would say nothing
    download(made, name)
  } catch (e) {
    notices.failed(explain(e as Error, FAILURES), 'save')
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
  notices.drop('save')
  try {
    download(await aiText(t), name)
  } catch (e) {
    notices.failed(explain(e as Error, FAILURES), 'save')
  }
}

/** Copies that text. */
export const copyForAi = (t: Trace) => copy('the events for AI', () => aiText(t, MAX_COPY).then((blob) => blob.text()))

/** Copies the events that the view lists, as they are in the file. */
export const copyListed = (t: Trace) => copy('the events as XML', () => toXml(t, app.listed))
