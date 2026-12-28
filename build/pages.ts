/** Makes the site's pages from the list of tools: their <head>, their first paint and the sitemap. */
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { createServer, type Plugin, type ViteDevServer } from 'vite'
import { page as home } from '../src/app/home/page.ts'
import { BROWSERS, NAME, SITE, SOURCE } from '../src/app/project.ts'
import type { PageInfo } from '../src/app/tool.ts'
import { TOOLS } from '../src/app/tools.ts'

interface Page {
  /** The HTML file, from the project's folder. */
  file: string
  url: string
  info: PageInfo
  /** The component written into the HTML at build time. */
  start: string
  /** For search engines: https://schema.org */
  data: object
}

export const PAGES: Page[] = [
  {
    file: 'index.html',
    url: `${SITE}/`,
    info: home,
    start: '/src/app/home/Home.svelte',
    data: { '@type': 'WebSite', name: NAME, url: `${SITE}/` },
  },
  ...TOOLS.map(({ id, path, page }) => ({
    file: `${path}/index.html`,
    url: `${SITE}/${path}/`,
    info: page,
    start: `/src/tools/${id}/ui/Start.svelte`,
    data: {
      '@type': 'WebApplication',
      name: page.app.name,
      url: `${SITE}/${path}/`,
      description: page.app.description,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      browserRequirements: `Requires JavaScript. Works in ${BROWSERS}.`,
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      license: 'https://www.apache.org/licenses/LICENSE-2.0',
      screenshot: page.app.screenshot && SITE + page.app.screenshot,
      sameAs: SOURCE,
      featureList: page.app.features,
    },
  })),
]

const HEAD = '<!--head-->'
const SLOT = '<div id="app"></div>'
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

/** What every page has in its <head>. */
export function headOf({ url, info, data }: Page): string {
  const { title, description, share } = info
  const og = (name: string, content: string) => `<meta property="og:${name}" content="${escape(content)}" />`
  return [
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="color-scheme" content="light" />',
    '<script src="/theme.js"></script>',
    // Fonts are always fetched with CORS, so without crossorigin it would load twice.
    '<link rel="preload" href="/src/app/fonts/source-sans-3-latin.woff2" as="font" type="font/woff2" crossorigin />',
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    '<link rel="icon" href="/icon.svg" type="image/svg+xml" />',
    og('type', 'website'),
    og('site_name', NAME),
    og('url', url),
    og('title', share.title),
    og('description', share.text),
    og('image', SITE + share.image),
    og('image:width', '1200'),
    og('image:height', '630'),
    og('image:alt', share.imageAlt),
    '<meta name="twitter:card" content="summary_large_image" />',
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [data] }).replaceAll('<', '\\u003c')}</script>`,
  ].join('\n    ')
}

export const sitemap = () =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${p.url}</loc></url>\n`).join('')}</urlset>\n`

function heads(): Plugin {
  return {
    name: 'page-heads',
    transformIndexHtml: {
      order: 'pre', // so that Vite sees the scripts in it
      handler(html, { path }) {
        const page = PAGES.find((p) => `/${p.file}` === path)
        if (!page || !html.includes(HEAD)) throw new Error(`${path} is not the page of a tool in src/app/tools.ts, or has no ${HEAD}`)
        return html.replace(HEAD, () => headOf(page))
      },
    },
    generateBundle() {
      if (this.environment.name === 'client') this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() })
    },
  }
}

/** Puts the start pages in the built HTML, for crawlers that run no scripts and a faster first paint. src/app/mount.ts replaces it with the app. */
function prerender(): Plugin {
  let server: Promise<ViteDevServer> | undefined // one for all pages
  return {
    name: 'prerender-start',
    apply: 'build',
    async transformIndexHtml(html, { path }) {
      const page = PAGES.find((p) => `/${p.file}` === path)
      if (!page || !html.includes(SLOT)) throw new Error(`${path} has no component or no ${SLOT}`)
      server ??= createServer({
        configFile: false,
        plugins: [svelte({ configFile: false })],
        appType: 'custom',
        logLevel: 'warn',
        cacheDir: 'node_modules/.vite-prerender', // apart from a running dev server's
        server: { middlewareMode: true, ws: false },
      })
      const vite = await server
      const [{ default: Start }, { render }] = await Promise.all([vite.ssrLoadModule(page.start), vite.ssrLoadModule('svelte/server')])
      // The empty strip holds the place of Rail.svelte, so nothing moves when the app starts.
      const first = `<div class="flex h-full max-lg:flex-col"><div class="bg-chrome border-line w-14 shrink-0 border-r max-lg:h-12 max-lg:w-full max-lg:border-r-0 max-lg:border-b"></div>${render(Start).body}</div>`
      return html.replace(SLOT, () => `<div id="app">${first}</div>`)
    },
    async closeBundle() {
      await (await server)?.close()
      server = undefined
    },
  }
}

export const pages = () => [heads(), prerender()]
