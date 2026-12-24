import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { NAME, SITE } from '#app/project.ts'
import { TOOLS } from '#app/tools.ts'
import { headOf, PAGES, sitemap } from '../../build/pages.ts'

interface Rule {
  source?: string
  regex?: string
  headers: { key: string; value: string }[]
}

const root = (path: string) => new URL(`../../${path}`, import.meta.url)
const read = (path: string) => readFileSync(root(path), 'utf8')
const hosting: { headers: Rule[]; redirects: { regex: string; destination: string }[] } = JSON.parse(read('firebase.json')).hosting
const rules = hosting.headers

it('the deployed page can connect to nothing but its demo trace', () => {
  const policies = rules.flatMap((r) => r.headers.filter((h) => h.key === 'Content-Security-Policy').map((h) => [r.source, h.value]))
  expect(policies).toHaveLength(1)
  expect(policies[0][0]).toBe('**')
  const connect = policies[0][1]!.split('; ').find((d) => d.startsWith('connect-src '))
  expect(connect).toBe(`connect-src ${SITE}/demo.zip https://pegatoolkit.firebaseapp.com/demo.zip`)
  expect(existsSync(root('public/demo.zip'))).toBe(true)
  expect(policies[0][1]).toContain("form-action 'none'")
})

it('search engines are given one address for each page', () => {
  expect(read('public/robots.txt')).toContain(`Sitemap: ${SITE}/sitemap.xml`)
  expect(PAGES.map((p) => p.url)).toEqual([`${SITE}/`, ...TOOLS.map((t) => `${SITE}/${t.path}/`)])
  for (const page of PAGES) {
    expect(read(page.file)).toContain('<!--head-->')
    const head = headOf(page)
    expect(/<link rel="canonical" href="([^"]+)"/.exec(head)![1]).toBe(page.url)
    expect(/<meta property="og:url" content="([^"]+)"/.exec(head)![1]).toBe(page.url)
    expect(head).toContain(`<meta property="og:site_name" content="${NAME}" />`)
    expect(sitemap()).toContain(`<loc>${page.url}</loc>`)
    const data = JSON.parse(/<script type="application\/ld\+json">([^]*?)<\/script>/.exec(head)![1])
    expect(data['@graph'].map((item: { url: string }) => item.url)).toEqual([page.url])
    const images = [...head.matchAll(/"([^"]+\.(?:png|webp))"/g)].map((m) => m[1])
    expect(images.length).toBeGreaterThan(0)
    for (const image of images) {
      expect(image.startsWith(`${SITE}/`), image).toBe(true)
      expect(existsSync(root(`public${image.slice(SITE.length)}`)), image).toBe(true)
    }
  }
})

it('links to the first addresses of the tools still work', () => {
  const target = (path: string) => hosting.redirects.find((r) => new RegExp(r.regex).test(path))?.destination
  for (const [old, now] of [['/trace', '/tracer-viewer/'], ['/logs', '/log-viewer/']]) {
    for (const path of [old, `${old}/`, `${old}/index.html`]) expect(target(path), path).toBe(now)
    expect(PAGES.map((p) => p.url)).toContain(SITE + now)
  }
  for (const { file } of PAGES) for (const path of [`/${file}`, `/${file.replace('index.html', '')}`]) expect(target(path), path).toBeUndefined()
})

it('text from a tool can not break out of the head', () => {
  const [page] = PAGES
  const head = headOf({ ...page, info: { ...page.info, title: 'A < B & "C"' }, data: { name: '</script>' } })
  expect(head).toContain('<title>A &lt; B &amp; &quot;C&quot;</title>')
  expect(head).toContain('{"name":"\\u003c/script>"}')
})

it('the site is still Google verified', () => {
  expect(read('index.html')).toContain('<meta name="google-site-verification" content="JkvL5SHuCOhCscNmVZceOJcynJJ6njF9Yyvcu7PFM_g" />')
})

it('the pages themselves are never cached, so a deploy shows at once', () => {
  const rule = new RegExp(rules.find((r) => r.headers.some((h) => h.value === 'no-cache'))!.regex!)
  for (const { file } of PAGES) for (const path of [`/${file}`, `/${file.replace('index.html', '')}`]) expect(path).toMatch(rule)
  expect('/assets/index.js').not.toMatch(rule)
})
