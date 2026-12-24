import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'logs',
  path: 'log-viewer',
  name: 'Log viewer',
  icon: 'logs',
  card: {
    text: 'For what happened on your nodes, from the PegaRULES logs.',
    points: ['All nodes merged in time order', 'Repeated errors grouped, with their root cause', 'Everything one requestor or user did'],
    opens: 'Opens a zip with the logs of one node or many, or single log files.',
  },
  page: {
    title: 'Log viewer for Pega: open PegaRULES logs in your browser',
    description: 'Free online viewer for PegaRULES log files. Open the zip from all nodes in your browser to search, filter and group errors. Nothing is uploaded.',
    share: {
      title: 'Open PegaRULES logs in your browser',
      text: 'Search, filter and group the errors of all your Pega nodes at once. Free, and nothing is uploaded.',
      image: '/og-logs.png',
      imageAlt: 'PegaRULES logs open in Log viewer for Pega',
    },
    app: {
      name: 'Log viewer for Pega',
      description: 'Opens PegaRULES log files in the browser, from one node or many, without uploading them.',
      screenshot: '/screenshot-logs.webp',
      features: [
        'Logs of all nodes merged in time order',
        'Search language with facets and a histogram',
        'Repeated errors grouped with their root cause',
        'Everything one requestor, user or thread did',
        'Memory, requestors and threads per node',
        'Export as CSV or log text',
      ],
    },
  },
}
