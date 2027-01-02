import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'logs',
  path: 'log-viewer',
  name: 'Log viewer',
  word: 'M7.5 11.5v7h3M12.5 13.5a2 2 0 0 1 4 0v3a2 2 0 0 1-4 0zM22.5 13.25a2 2 0 0 0-4 .25v3a2 2 0 0 0 4 0v-1h-1.5M28.5 13.25a1.75 1.75 0 0 0-2-1.75c-2.7 0-2.7 3.5 0 3.5s2.7 3.5 0 3.5a1.75 1.75 0 0 1-2-1.75', // LOGS
  icon: [
    ['faint', 'M7 24h11'],
    ['bar', 'M34.5 31l3 3'],
    ['shape', 'M36 27a5.75 5.75 0 1 1-11.5 0a5.75 5.75 0 0 1 11.5 0'],
    ['problem', 'M30.25 24.25v2.5M30.25 29.75v.01'],
  ],
  zone: 'bg-drop-purple',
  tint: 'bg-tool-purple/10 text-tool-purple',
  card: {
    opens: 'Opens the zip of logs you download from Pega Studio or Pega Cloud, or single log files.',
    // Log entries with an error among them, under a magnifying glass.
    picture: [
      ['bar', 'M22 66v.01M22 92v.01'],
      ['faint', 'M34 66h44M34 92h36'],
      ['problem', 'M22 79v.01M34 79h56'],
      ['bar', 'M126 94l14 14'],
      ['shape', 'M132 78a22 22 0 1 1-44 0a22 22 0 0 1 44 0'],
      ['problem', 'M110 67v12M110 89v.01'],
    ],
  },
  stored: [['log-viewer', 'settings']],
  page: {
    title: 'Log viewer for Pega: open PegaRULES and alert logs',
    description: 'Free online viewer for PegaRULES, alert, security event and data flow logs. Open the zip in your browser to search and group errors. Nothing is uploaded.',
    share: {
      title: 'Open PegaRULES logs in your browser',
      text: 'Search, filter and group the errors of all your Pega nodes at once. Free, and nothing is uploaded.',
      image: '/og-logs.png',
      imageAlt: 'PegaRULES logs open in Log viewer for Pega',
    },
    app: {
      name: 'Log viewer for Pega',
      description: 'Opens PegaRULES, alert, security event and data flow logs in the browser, from one node or many, without uploading them.',
      screenshot: '/screenshot-logs.webp',
      features: [
        'Logs of all nodes merged in time order',
        'Search language with facets and a histogram',
        'Repeated errors grouped with their root cause',
        'Alerts and security events with each value named',
        'Everything one requestor, user or thread did',
        'Export as text, or copy to the clipboard',
      ],
    },
  },
}
