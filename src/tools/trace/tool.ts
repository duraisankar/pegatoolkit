import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'trace',
  path: 'tracer-viewer',
  name: 'Tracer viewer',
  icon: [
    ['bar', 'M6.5 12h8'],
    ['problem', 'M9.5 15.5h8'],
    ['faint', 'M11.5 19h3'],
    ['shape', 'M26 20.5a5.25 5.25 0 1 1-10.5 0a5.25 5.25 0 0 1 10.5 0'],
    ['line', 'M20.75 17.75v2.75l1.75 1.25'],
  ],
  zone: 'bg-drop-teal',
  tint: 'bg-tool-teal/10 text-tool-teal',
  card: {
    opens: 'Opens the zip you save from the Tracer window in Pega, or the XML file inside it.',
    // A waterfall with a slow step, and a stopwatch.
    picture: [
      ['bar', 'M22 38h72'],
      ['faint', 'M32 51h20'],
      ['problem', 'M46 64h58'],
      ['faint', 'M56 77h30'],
      ['faint', 'M66 90h14'],
      ['line', 'M118 66v-7M112 58h12'],
      ['shape', 'M140 88a22 22 0 1 1-44 0a22 22 0 0 1 44 0'],
      ['line', 'M118 75v13l8 6'],
    ],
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
        'Export what a search finds as text for an AI assistant, or copy it as XML',
      ],
    },
  },
}
