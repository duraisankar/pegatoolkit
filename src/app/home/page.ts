import { NAME } from '../project.ts'
import type { PageInfo } from '../tool.ts'

/** Say here what the tools open when one is added. */
export const page: PageInfo = {
  title: `${NAME}: open Pega traces and logs in your browser`,
  description: 'Free online viewers for Pega Tracer files and PegaRULES logs. Open the zip in your browser to find slow steps, failures and repeated errors. Nothing is uploaded.',
  share: {
    title: 'Open Pega traces and logs in your browser',
    text: 'Find slow steps, failures and repeated errors in Pega Tracer files and PegaRULES logs. Free, and nothing is uploaded.',
    image: '/og.png',
    imageAlt: 'A Pega trace open in the tracer viewer',
  },
}
