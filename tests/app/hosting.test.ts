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
const rules: Rule[] = JSON.parse(read('firebase.json')).hosting.headers

const policies = rules.flatMap((r) => r.headers.filter((h) => h.key === 'Content-Security-Policy').map((h) => [r.source, h.value]))

it('only the page of the REST client can connect to other sites, and is as strict in all else', () => {
  expect(policies.map(([source]) => source)).toEqual(['**', '/rest-client/**'])
  const but = (policy: string) => policy.split('; ').filter((d) => !d.startsWith('connect-src '))
  expect(but(policies[1][1]!)).toEqual(but(policies[0][1]!))
  expect(policies[1][1]!.split('; ').find((d) => d.startsWith('connect-src '))).toBe('connect-src https: http:')
  expect(TOOLS.filter((t) => `/${t.path}/`.startsWith('/rest-client/')).map((t) => t.id)).toEqual(['rest'])
})

it('every other page can connect to nothing but the demo files', () => {
  const connect = policies[0][1]!.split('; ').find((d) => d.startsWith('connect-src '))
  const demos = ['demo.zip', 'demo-logs.zip']
  expect(connect).toBe(`connect-src ${demos.flatMap((d) => [`${SITE}/${d}`, `https://pegatoolkit.firebaseapp.com/${d}`]).join(' ')}`)
  for (const demo of demos) expect(existsSync(root(`public/${demo}`)), demo).toBe(true)
  expect(policies[0][1]).toContain("form-action 'none'")
  expect(policies[0][1]!.split('; ')).toContain("font-src 'self'")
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
