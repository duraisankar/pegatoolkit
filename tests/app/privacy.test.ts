import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

interface Ban {
  what: string
  finds: RegExp
  /** The only files that may use it. A new one here is a decision for the owner of the project. */
  allowed: string[]
}

// firebase.json also makes the browser block most of this, but only on the live site, and it knows nothing of logging and storage.
const BANS: Ban[] = [
  {
    what: 'requests',
    finds: /(?<![.\w$])fetch\s*\(|\b(?:window|self|globalThis)\.fetch\b|\b(?:XMLHttpRequest|sendBeacon|WebSocket|WebSocketStream|EventSource|WebTransport|RTCPeerConnection|importScripts)\b/,
    allowed: ['src/shared/core/demo.ts'],
  },
  {
    what: 'anything loaded from another site',
    finds: /\b(?:src|srcset|poster|action|formaction|ping)\s*=\s*["'{`]*(?:https?:)?\/\/|<link\b[^>]*\bhref\s*=\s*["'{`]*(?:https?:)?\/\/|url\(\s*["']?(?:https?:)?\/\/|(?:@import|\bfrom|\bimport)\s*\(?\s*["'](?:https?:)?\/\//,
    allowed: [],
  },
  { what: 'logging', finds: /\bconsole\s*(?:\.|\?\.|\[)|\breportError\s*\(/, allowed: [] },
  { what: 'cookies', finds: /\bdocument\.cookie\b|\bcookieStore\b/, allowed: [] },
  {
    what: 'storage for more than settings and bookmarks',
    finds: /\b(?:sessionStorage|indexedDB|serviceWorker)\b|\bcaches\.\w+\s*\(|\bstorage\.getDirectory\b/,
    allowed: [],
  },
  {
    what: 'localStorage',
    finds: /\blocalStorage\b/,
    allowed: ['src/app/theme.svelte.ts', 'src/shared/ui/settings.svelte.ts', 'src/tools/trace/main.ts', 'src/tools/trace/ui/overview/bookmarks.svelte.ts'],
  },
  {
    what: 'changes to the address, or pages opened by code',
    finds: /\b(?:pushState|replaceState)\s*\(|\blocation(?:\.(?:href|hash|search))?\s*=(?!=)|\blocation\.(?:assign|replace)\s*\(|\bwindow\.open\s*\(\s*(?!'')/,
    allowed: [],
  },
]

const files = ['src', 'templates'].flatMap((folder) =>
  readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(ts|svelte|css|html)$/.test(f.name))
    .map((f) => join(f.parentPath, f.name).slice(ROOT.length)),
)
const pages = readdirSync(ROOT, { withFileTypes: true })
  .filter((f) => f.isDirectory() && /^[a-z]+-viewer$/.test(f.name))
  .map((f) => `${f.name}/index.html`)
const texts = [...files, 'index.html', ...pages].map((file) => ({ file, text: readFileSync(join(ROOT, file), 'utf8') }))

it.each(BANS)('the site has no $what, but where the owner allowed it', ({ finds, allowed }) => {
  expect(texts.length).toBeGreaterThan(100)
  const found = texts.filter(({ text }) => finds.test(text)).map(({ file }) => file)
  expect(found.sort(), 'Privacy rules in CLAUDE.md: change the code, not this test').toEqual(allowed)
})

it.each([
  ['requests', "await fetch('/api')"],
  ['requests', 'window.fetch(url)'],
  ['requests', "navigator.sendBeacon('/a', name)"],
  ['requests', "new WebSocket('wss://a.b')"],
  ['anything loaded from another site', '<script src="https://a.b/c.js"></script>'],
  ['anything loaded from another site', '<img src="//a.b/c.gif" />'],
  ['anything loaded from another site', '<link rel="stylesheet" href="https://fonts.a.b/css" />'],
  ['anything loaded from another site', "src: url('https://a.b/c.woff2')"],
  ['anything loaded from another site', "await import('https://a.b/c.js')"],
  ['logging', 'console.error(e)'],
  ['cookies', "document.cookie = 'a=b'"],
  ['storage for more than settings and bookmarks', "indexedDB.open('files')"],
  ['storage for more than settings and bookmarks', "sessionStorage.setItem('a', name)"],
  ['localStorage', "localStorage.setItem('a', name)"],
  ['changes to the address, or pages opened by code', 'location.hash = file.name'],
  ['changes to the address, or pages opened by code', "history.replaceState(null, '', `?file=${name}`)"],
  ['changes to the address, or pages opened by code', 'window.open(`https://a.b/?q=${name}`)'],
])('finds %s: %s', (what, text) => {
  expect(BANS.find((b) => b.what === what)!.finds.test(text)).toBe(true)
})

it('leaves links and plain words alone', () => {
  const fine = [
    '<a href="https://docs.pega.com/">Pega</a>',
    'Zero cookies. Open the console to fetch it.',
    "window.open('', '_blank', 'popup')",
    'if (location.hash === a) x()',
  ]
  for (const text of fine) expect(BANS.filter((b) => b.finds.test(text)).map((b) => b.what), text).toEqual([])
})
