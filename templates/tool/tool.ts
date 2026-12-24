import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'sample',
  path: 'sample',
  name: 'Sample viewer',
  icon: 'page', // a name from src/shared/ui/Icon.svelte
  card: {
    text: 'TODO: when to use this tool.',
    points: ['TODO: what it shows', 'TODO: what it finds', 'TODO: what else it does'],
    opens: 'TODO: which files it opens.',
    picture: '/home-trace.svg', // TODO: its own drawing in public/, 520 by 260
  },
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
