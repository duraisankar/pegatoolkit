import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'sample',
  path: 'sample',
  name: 'Sample viewer',
  icon: 'page', // a name from src/shared/ui/Icon.svelte
  zone: 'bg-drop', // or another of the drop colours in src/app/app.css
  tint: 'bg-hover text-accent', // or the tool colour that goes with it, as in the other tools
  card: {
    opens: 'TODO: which files it opens, and where people get them.',
    pattern: 'diamonds', // or another from src/app/home/CardArt.svelte
    picture: [['faint', 'M24 40h76M24 56h52M24 72h64M24 88h34']], // TODO: what the tool shows, drawn as in the other tools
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
