import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'trace',
  path: 'tracer-viewer',
  name: 'Tracer viewer',
  icon: 'waterfall',
  zone: 'bg-drop-teal',
  tint: 'bg-tool-teal/10 text-tool-teal',
  card: {
    opens: 'Opens the zip you save from the Tracer window in Pega, or the XML file inside it.',
    points: ['Table, tree and waterfall', 'Slowest events, hotspots and repeated queries', 'Two traces side by side'],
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
        'Table, tree and waterfall views',
        'Lists of failures, exceptions, alerts, slowest events and repeated queries',
        'Side-by-side comparison of two traces',
        'Search by field and by the values on pages, with filters and bookmarks',
      ],
    },
  },
}
