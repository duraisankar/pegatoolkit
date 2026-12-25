import { serve } from '#shared/core/worker.ts'
import { dataText } from '../core/ai-text.ts'

const calls = { data: dataText }
export type Calls = typeof calls

serve(calls)
