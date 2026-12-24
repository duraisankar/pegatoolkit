import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'trace',
  path: 'tracer-viewer',
  name: 'Tracer viewer',
  icon: 'waterfall',
  card: {
    text: 'For one flow that is slow or fails, recorded with Pega Tracer.',
    points: ['Tree, table, waterfall and flame graph', 'Slowest events, hotspots and repeated queries', 'Two traces side by side'],
    opens: 'Opens the zip saved from Tracer, or the XML inside it.',
    picture: '/home-trace.svg',
  },
  page: {
    title: 'Tracer viewer for Pega: open Tracer files in your browser',
    description: 'Free online viewer for Pega Tracer files. Open the zip or XML in your browser to find slow steps, failures and repeated queries. Nothing is uploaded.',
    share: {
      title: 'Open Pega Tracer files in your browser',
      text: 'Find slow steps, failures and repeated queries in a Pega trace. Free, and nothing is uploaded.',
      image: '/og.png',
      imageAlt: 'A Pega trace open in Tracer viewer for Pega',
    },
    app: {
      name: 'Tracer viewer for Pega',
      description: 'Opens Pega Tracer zip and XML files in the browser, without uploading them.',
      screenshot: '/screenshot.webp',
      features: [
        'Tree, table, waterfall and flame graph views',
        'Lists of failures, exceptions, alerts, slowest events and repeated queries',
        'Side-by-side comparison of two traces',
        'Search, filters and bookmarks',
      ],
    },
  },
}
