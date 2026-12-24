import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { addTool } from '../../scripts/new-tool.ts'

const LIST = 'src/app/tools.ts'
let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'new-tool-'))
  mkdirSync(join(root, 'src/tools/logs'), { recursive: true })
  mkdirSync(join(root, 'src/app'))
  cpSync(fileURLToPath(new URL(`../../${LIST}`, import.meta.url)), join(root, LIST))
})
afterEach(() => rmSync(root, { recursive: true }))
const read = (path: string) => readFileSync(join(root, path), 'utf8')

// Not a name that a real tool may get, since the list is the real one.
it('makes a tool with its own page, code, test and place in the list', () => {
  const files = addTool('zz-try', 'Zz try', root)
  expect(read('zz-try/index.html')).toContain('src="/src/tools/zz-try/main.ts"')
  expect(read('src/tools/zz-try/tool.ts')).toContain("id: 'zz-try',\n  path: 'zz-try',\n  name: 'Zz try',")
  expect(read('src/tools/zz-try/ui/App.svelte')).toContain('tool="zz-try"')
  expect(read('tests/zz-try/open.test.ts')).toContain("'#tools/zz-try/core/open.ts'")
  expect(read(LIST)).toContain("import { tool as zzTry } from '../tools/zz-try/tool.ts'\n")
  expect(read(LIST)).toMatch(/,\n {2}zzTry,\n\]\n$/)
  for (const file of files) expect(readFileSync(file, 'utf8'), file).not.toMatch(/sample/i)
})

it('refuses an id that is in use or can not be an address, and changes nothing', () => {
  const before = read(LIST)
  for (const id of ['logs', 'src', 'assets', 'Rule', 'rule_diff', '../up', '']) expect(() => addTool(id, 'Zz try', root), id).toThrow()
  expect(() => addTool('zz-try', "Rule's", root)).toThrow('Give the tool a name')
  expect(read(LIST)).toBe(before)
  expect(existsSync(join(root, 'zz-try'))).toBe(false)
})
