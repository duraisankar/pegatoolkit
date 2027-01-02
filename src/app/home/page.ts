import { NAME } from '../project.ts'
import type { PageInfo } from '../tool.ts'

/** Say here what the tools open when one is added. */
export const page: PageInfo = {
  title: `${NAME}: Pega traces, logs and REST calls in your browser`,
  description: 'Free online viewers for Pega Tracer files and PegaRULES logs, which are never uploaded, a REST client for your Postman collections, a JSON formatter, a JWT decoder and a Base64 converter.',
  share: {
    title: 'Open Pega traces and logs in your browser',
    text: 'Find slow steps, failures and repeated errors in Pega Tracer files and PegaRULES logs. Free, and nothing is uploaded.',
    image: '/og.png',
    imageAlt: 'A Pega trace open in the tracer viewer',
  },
}
