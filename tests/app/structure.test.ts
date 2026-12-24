import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { TOOLS } from '#app/tools.ts'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const HOW = 'docs/ARCHITECTURE.md says why'

interface Import {
  path: string
  /** Gone once compiled. */
  type: boolean
}
function importsOf(text: string): Import[] {
  const found = [...text.matchAll(/^[ \t]*(?:import|export)\s+(type\s)?(?:[^'"`;]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)].map((m) => ({ path: m[2], type: m[1] !== undefined }))
  for (const m of text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]/g)) found.push({ path: m[1], type: false })
  return found
}

/** The part of the project a file belongs to: `shared`, `app` or `tools/<id>`. */
const partOf = (file: string) => /^src\/(shared|app|tools\/[^/]+)\//.exec(file)?.[1]
/** The layer inside that part: core, workers or ui. */
const layerOf = (file: string) => /^src\/(?:shared|tools\/[^/]+)\/(core|workers|ui)\//.exec(file)?.[1]

/** Which rules the imports of a file break. */
function broken(file: string, text: string): string[] {
  const part = partOf(file)
  if (!part) return [`${file} is in no part of src: put it in app, shared or tools/<id>`]
  const out: string[] = []
  for (const { path, type } of importsOf(text)) {
    const no = (why: string) => out.push(`${file} imports ${path}: ${why}`)
    if (!/^[.#]/.test(path)) {
      if (!/^svelte(\/|$)/.test(path)) no('the app has no runtime dependencies but Svelte')
      else if (layerOf(file) === 'core') no('core code has no UI')
      continue
    }
    const target = path.startsWith('#') ? `src/${path.slice(1)}` : normalize(join(dirname(file), path))
    if (target === 'package.json') continue
    const to = partOf(target)
    if (!to) no('it is outside src')
    else if (to === part) {
      if (path.startsWith('#')) no('use a relative path inside a part')
    } else {
      const manifest = file === 'src/app/tools.ts' && /^src\/tools\/[^/]+\/tool\.ts$/.test(target)
      if (part === 'shared') no('shared code knows nothing of the app or its tools')
      else if (to.startsWith('tools/') && !manifest) no(part === 'app' ? 'the app knows only the tool.ts of a tool' : 'tools do not use each other; move what both need to shared')
      else if (!path.startsWith('#') && !manifest) no('use #shared/ or #app/ for another part')
    }
    const [from, layer] = [layerOf(file), layerOf(target)]
    if (from === 'core' && (to === 'app' || layer === 'ui' || layer === 'workers')) no('core code has no UI')
    if (from === 'workers' && (to === 'app' || layer === 'ui')) no('workers have no UI')
    if (/\/tool\.ts$/.test(file) && part !== 'app' && !type) no('tool.ts is part of every page, so it may import only types')
  }
  return out
}

it('no part of the code reaches into one it must not know', () => {
  const files = readdirSync(join(ROOT, 'src'), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(ts|svelte)$/.test(f.name))
    .map((f) => join(f.parentPath, f.name).slice(ROOT.length))
  expect(files.length).toBeGreaterThan(100)
  expect(files.flatMap((f) => broken(f, readFileSync(join(ROOT, f), 'utf8'))), HOW).toEqual([])
})

it.each([
  ['src/tools/logs/ui/a.ts', "import { x } from '#tools/trace/core/tree.ts'"],
  ['src/tools/logs/ui/a.ts', "import { x } from '../../trace/core/tree.ts'"],
  ['src/tools/logs/ui/a.ts', "import { x } from '../../../shared/ui/dismiss.ts'"],
  ['src/tools/logs/ui/a.ts', "import {\n  x,\n} from 'lodash'"],
  ['src/tools/logs/ui/a.ts', "const x = await import('#tools/trace/core/tree.ts')"],
  ['src/tools/logs/ui/a.ts', "export { x } from '#tools/trace/core/tree.ts'"],
  ['src/tools/logs/core/a.ts', "import type { X } from '../ui/state.svelte.ts'"],
  ['src/tools/logs/core/a.ts', "import { tick } from 'svelte'"],
  ['src/tools/logs/core/a.ts', "import { x } from '#shared/ui/prefs.ts'"],
  ['src/tools/logs/workers/a.ts', "import { x } from '../ui/state.svelte.ts'"],
  ['src/tools/logs/tool.ts', "import { x } from './core/fields.ts'"],
  ['src/shared/ui/a.ts', "import { NAME } from '#app/project.ts'"],
  ['src/app/Rail.svelte', "  import App from '../tools/logs/ui/App.svelte'"],
  ['src/other/a.ts', ''],
])('finds what breaks the rules: %s with %s', (file, text) => {
  expect(broken(file, text)).not.toEqual([])
})

it.each([
  ['src/tools/logs/ui/a.ts', "import Icon, { type IconName } from '#shared/ui/Icon.svelte'\nimport Shell from '#app/Shell.svelte'\nimport { tick } from 'svelte'\nimport { x } from '../core/log.ts'"],
  ['src/tools/logs/tool.ts', "import type { Tool } from '#app/tool.ts'"],
  ['src/app/tools.ts', "import { tool as logs } from '../tools/logs/tool.ts'"],
])('leaves what follows them alone: %s', (file, text) => {
  expect(broken(file, text)).toEqual([])
})

it('every tool is listed, and has what the build and the site expect', () => {
  const folders = readdirSync(join(ROOT, 'src/tools'), { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name) // prettier-ignore
  expect(TOOLS.map((t) => t.id).sort()).toEqual(folders.sort())
  for (const { id, path, page } of TOOLS) {
    for (const file of [`${path}/index.html`, `src/tools/${id}/main.ts`, `src/tools/${id}/ui/Start.svelte`, `tests/${id}`]) expect(existsSync(join(ROOT, file)), file).toBe(true)
    expect(readFileSync(join(ROOT, path, 'index.html'), 'utf8')).toContain(`src="/src/tools/${id}/main.ts"`)
    for (const image of [page.share.image, page.app.screenshot]) if (image) expect(existsSync(join(ROOT, 'public', image)), image).toBe(true)
  }
})
