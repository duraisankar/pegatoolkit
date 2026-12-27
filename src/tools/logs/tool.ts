import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'logs',
  path: 'log-viewer',
  name: 'Log viewer',
  icon: [
    ['bar', 'M6.5 12v.01M6.5 19v.01'],
    ['faint', 'M10 12h9M10 19h5'],
    ['problem', 'M6.5 15.5v.01M10 15.5h7'],
    ['bar', 'M23.5 23l2.5 2.5'],
    ['shape', 'M25 19.25a5.25 5.25 0 1 1-10.5 0a5.25 5.25 0 0 1 10.5 0'],
    ['problem', 'M19.75 16.75v2.25M19.75 21.75v.01'],
  ],
  zone: 'bg-drop-purple',
  tint: 'bg-tool-purple/10 text-tool-purple',
  card: {
    opens: 'Opens the zip of logs you download from Pega Studio or Pega Cloud, or single log files.',
    // Log entries with an error among them, under a magnifying glass.
    picture: [
      ['bar', 'M22 38v.01M22 51v.01M22 77v.01M22 90v.01'],
      ['faint', 'M34 38h70M34 51h44M34 77h36M34 90h48'],
      ['problem', 'M22 64v.01M34 64h60'],
      ['bar', 'M126 94l14 14'],
      ['shape', 'M132 78a22 22 0 1 1-44 0a22 22 0 0 1 44 0'],
      ['problem', 'M110 67v12M110 89v.01'],
    ],
  },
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
