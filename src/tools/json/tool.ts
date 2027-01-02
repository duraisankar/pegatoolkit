import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'json',
  path: 'json-formatter',
  name: 'JSON formatter',
  word: 'M10.5 11.5v5.5a1.5 1.5 0 0 1-3 0M16.5 13.25a1.75 1.75 0 0 0-2-1.75c-2.7 0-2.7 3.5 0 3.5s2.7 3.5 0 3.5a1.75 1.75 0 0 1-2-1.75M18.5 13.5a2 2 0 0 1 4 0v3a2 2 0 0 1-4 0zM24.5 18.5v-7l4 7v-7', // JSON
  icon: [
    ['faint', 'M7 24h12'],
    ['shape', 'M25 21.5h13v12.5h-13z'],
    ['line', 'M30 24.5c-2 0 0 3.25-2 3.25c2 0 0 3.25 2 3.25M33 24.5c2 0 0 3.25 2 3.25c-2 0 0 3.25-2 3.25'],
  ],
  zone: 'bg-drop-green',
  tint: 'bg-tool-green/10 text-tool-green',
  card: {
    opens: 'Lays out JSON that you paste or open, and shows where it is wrong.',
    // JSON laid out in steps, and a sheet with braces.
    picture: [
      ['bar', 'M22 66h10M34 79h10M34 92h10'],
      ['faint', 'M44 66h32M56 79h20M56 92h12'],
      ['shape', 'M88 56h44v52h-44z'],
      ['line', 'M105 68c-8 0 0 14-8 14c8 0 0 14 8 14M115 68c8 0 0 14 8 14c-8 0 0 14-8 14'],
    ],
  },
  stored: [['json-formatter', 'settings']],
  page: {
    title: 'JSON formatter: format and check JSON in your browser',
    description: 'Free online JSON formatter and validator. Paste JSON or open a file of up to 100 MB, see where it is wrong, and fold, search and copy it. Nothing is uploaded.',
    share: {
      title: 'Format JSON in your browser',
      text: 'Paste JSON or open a file, and see exactly where it is wrong. Free, and nothing is uploaded.',
      image: '/og-json.png',
      imageAlt: 'JSON laid out in the JSON formatter',
    },
    app: {
      name: 'JSON formatter',
      description: 'Lays out and checks JSON in the browser, without uploading it.',
      features: [
        'Paste JSON or open a file of up to 100 MB',
        'Formatted at once, in an editor',
        'The line and column of a mistake, and what is wrong',
        'Values kept exactly as they are written',
        'Objects and lists that fold',
        'Text search',
        'Copy or save it, indented or minified',
      ],
    },
  },
}
