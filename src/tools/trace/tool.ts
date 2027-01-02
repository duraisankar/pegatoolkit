import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'trace',
  path: 'tracer-viewer',
  name: 'Tracer viewer',
  word: 'M4.5 11.5h4M6.5 11.5v7M10.5 18.5v-7h1.25a1.75 1.75 0 0 1 0 3.5h-1.25M12 15l1.5 3.5M15.5 18.5v-5.5a1.5 1.5 0 0 1 3 0v5.5M15.5 15.5h3M23.5 13a1.5 1.5 0 0 0-3 0v4a1.5 1.5 0 0 0 3 0M27.5 11.5h-2v7h2M25.5 15h1.75M29.5 18.5v-7h1.25a1.75 1.75 0 0 1 0 3.5h-1.25M31 15l1.5 3.5', // TRACER
  icon: [
    ['problem', 'M7 24h12'],
    ['shape', 'M37.5 28a6 6 0 1 1-12 0a6 6 0 0 1 12 0'],
    ['line', 'M31.5 24.75v3.25l2 1.5'],
  ],
  zone: 'bg-drop-teal',
  tint: 'bg-tool-teal/10 text-tool-teal',
  card: {
    opens: 'Opens the zip you save from the Tracer window in Pega, or the XML file inside it.',
    // A waterfall with a slow step, and a stopwatch.
    picture: [
      ['bar', 'M22 66h44'],
      ['problem', 'M36 79h56'],
      ['faint', 'M56 92h26'],
      ['line', 'M118 66v-7M112 58h12'],
      ['shape', 'M140 88a22 22 0 1 1-44 0a22 22 0 0 1 44 0'],
      ['line', 'M118 75v13l8 6'],
    ],
  },
  stored: [
    ['tracer-viewer', 'settings'],
    ['tracer-viewer-bookmarks', 'bookmarks and their notes'],
  ],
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
        'Export what a search finds as text for an AI assistant, or copy it as XML',
      ],
    },
  },
}
