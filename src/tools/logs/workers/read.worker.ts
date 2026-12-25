import { move, serve } from '#shared/core/worker.ts'
import { type Job, type Piece, reader } from '../core/open.ts'

const here = reader()
let pieces: AsyncGenerator<Piece>

/** Everything in a piece that can move without a copy. */
const buffersOf = (value: unknown): ArrayBuffer[] =>
  ArrayBuffer.isView(value) ? [value.buffer as ArrayBuffer] : value !== null && typeof value === 'object' && !(Array.isArray(value) && typeof value[0] === 'string') ? Object.values(value).flatMap(buffersOf) : []

/** Reads some of the files, for log.worker.ts. That asks for each piece, so none pile up. */
const calls = {
  start: (job: Job) => void (pieces = here.read(job)),
  async next(): Promise<Piece | null> {
    const { value, done } = await pieces.next()
    return done ? null : move(value, buffersOf(value))
  },
}
export type Calls = typeof calls

serve(calls)
