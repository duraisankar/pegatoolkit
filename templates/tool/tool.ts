import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'sample',
  path: 'sample',
  name: 'Sample viewer',
  word: 'M7 15h22', // TODO: a short word, drawn as in the other tools
  icon: [['faint', 'M7 24h12']], // TODO: a line and the badge of its card's picture, drawn as in the other tools
  zone: 'bg-drop', // or another of the drop colours in src/app/app.css
  tint: 'bg-hover text-accent', // or the tool colour that goes with it, as in the other tools
  card: {
    opens: 'TODO: which files it opens, and where people get them.',
    picture: [['faint', 'M22 66h76M22 79h52M22 92h64']], // TODO: what the tool shows, drawn as in the other tools
  },
  stored: [], // the key and a name of what it keeps in the browser, such as ['sample', 'settings']
  page: {
    title: 'Sample viewer for Pega: TODO what it opens',
    description: 'TODO: one or two sentences for search engines. Nothing is uploaded.',
    share: {
      title: 'TODO: the title of a shared link',
      text: 'TODO: what it does. Free, and nothing is uploaded.',
      image: '/og.png', // TODO: its own picture in public/, 1200 by 630, of synthetic data
      imageAlt: 'TODO: what the picture shows',
    },
    app: {
      name: 'Sample viewer for Pega',
      description: 'TODO: what it opens, without uploading it.',
      features: ['TODO: a feature'],
    },
  },
}
