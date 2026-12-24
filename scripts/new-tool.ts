// Adds a tool that works, made from templates/tool: npm run new:tool -- <id> "<Name>"
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
/** Folders of the project, and addresses that the site already uses. */
const TAKEN = ['app', 'assets', 'build', 'dist', 'docs', 'home', 'public', 'scripts', 'shared', 'src', 'templates', 'tests']

/** Makes the files in `root` and returns their paths. Changes nothing when the id or name can't be used. */
export function addTool(id: string, name: string, root = ROOT): string[] {
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id)) throw new Error(`"${id}" can't be an address. Use small letters, digits and single hyphens, such as rule-diff.`)
  if (!/^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(name)) throw new Error('Give the tool a name of letters, digits, spaces and hyphens, such as "Rule diff".')
  const tool = join(root, 'src/tools', id)
  if (TAKEN.includes(id) || [tool, join(root, id), join(root, 'tests', id)].some((p) => existsSync(p))) throw new Error(`"${id}" is already in use.`)

  const list = join(root, 'src/app/tools.ts')
  const before = readFileSync(list, 'utf8')
  const variable = id.replace(/-(.)/g, (_, c: string) => c.toUpperCase())
  const after = before
    .replace("import type { Tool } from './tool.ts'\n", (line) => `import { tool as ${variable} } from '../tools/${id}/tool.ts'\n${line}`)
    .replace(/\n\]\n$/, () => `\n  ${variable},\n]\n`)
  if (after.split(variable).length < before.split(variable).length + 2) throw new Error('src/app/tools.ts has changed too much to add a tool to it. Update scripts/new-tool.ts.')

  cpSync(join(ROOT, 'templates/tool'), tool, { recursive: true })
  const page = join(root, id, 'index.html')
  const test = join(root, 'tests', id, 'open.test.ts')
  mkdirSync(join(root, id))
  mkdirSync(join(root, 'tests', id), { recursive: true })
  renameSync(join(tool, 'index.html'), page)
  renameSync(join(tool, 'open.test.ts'), test)
  const files = [page, test, ...readdirSync(tool, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name))]
  for (const file of files) writeFileSync(file, readFileSync(file, 'utf8').replaceAll('Sample viewer', name).replace(/\bsample\b/g, id))
  writeFileSync(list, after)
  return [...files, list]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [id = '', name = ''] = process.argv.slice(2)
  try {
    const files = addTool(id, name)
    console.log(`${files.map((f) => f.slice(ROOT.length)).join('\n')}\n\n${name} is at /${id}/ once you run npm run dev.\nNext: fill in every TODO in src/tools/${id}, and say on the home page what it opens (src/app/home/page.ts).`)
  } catch (e) {
    console.error(`${(e as Error).message}\nUsage: npm run new:tool -- <id> "<Name>"`)
    process.exitCode = 1
  }
}
