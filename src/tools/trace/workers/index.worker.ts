import { indexTrace } from '../core/source.ts'
import type { Trace } from '../core/trace.ts'

export type IndexMessage =
  | { type: 'progress'; read: number; size: number; events: number }
  | { type: 'done'; trace: Trace }
  | { type: 'error'; name: string; message: string }

const post = (m: IndexMessage, transfer: Transferable[] = []) => postMessage(m, { transfer })

onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const trace = await indexTrace(file, file.name, (read, size, events) => post({ type: 'progress', read, size, events }))
    const buffers = [...Object.values(trace), ...Object.values(trace.text)].flatMap((v) => (ArrayBuffer.isView(v) ? [v.buffer as ArrayBuffer] : []))
    post({ type: 'done', trace }, buffers)
  } catch (e) {
    const { name, message } = e as Error
    post({ type: 'error', name, message })
  }
}
