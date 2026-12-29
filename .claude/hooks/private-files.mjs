/**
 * Looks at each shell command before it runs, for the sake of traces and logs:
 * these can hold customer data, and are often the only copy.
 *
 * - git add and git commit are refused for them. Git ignores *.xml and *.log, but not zips.
 * - Deleting or moving them asks the user first, but not in temporary folders.
 *
 * This catches slips. It does not follow every way that a shell has to write a command.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { relative, resolve } from 'node:path'

const DATA = /\.(?:zip|7z|rar|tar|t?gz|log|xml)$/i
const TEMPORARY = [tmpdir(), '/tmp', '/private/tmp', '/private/var/folders']
const REMOVES = ['rm', 'mv', 'unlink', 'trash', 'truncate', 'shred']
const ALL = ['.', './', '*', ':/', '-A', '--all', '-u', '--update']

const input = JSON.parse(readFileSync(0, 'utf8'))
const command = input.tool_input?.command ?? ''

function decide(permissionDecision, permissionDecisionReason) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason } }))
  process.exit()
}

/** The commands in a line, each as its words without quotes. */
function commandsOf(line) {
  const commands = [[]]
  for (const [word] of line.matchAll(/&&|\|\|?|;|&|\n|(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s"'\\;&|])+/gs)) {
    if (/^(?:&&|\|\|?|;|&|\n)$/.test(word)) commands.push([])
    else commands.at(-1).push(word.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'|\\(.)/gs, (_, a, b, c) => a ?? b ?? c))
  }
  return commands
}

/** The files with data that git sees a change in. */
function dataInGit(cwd) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  try {
    const root = git('rev-parse', '--show-toplevel').trim()
    return git('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all')
      .split('\0')
      .map((entry) => ({ staged: !' ?D'.includes(entry[0]), tracked: !entry.startsWith('??'), path: resolve(root, entry.slice(3)) }))
      .filter(({ path }) => DATA.test(path))
  } catch {
    return [] // no repository, so git itself will say so
  }
}

const values = { ...process.env, HOME: homedir() }
const filled = (word) => word.replace(/^~(?=\/|$)/, homedir()).replace(/\$(?:\{(\w+)\}|(\w+))/g, (whole, a, b) => values[a ?? b] ?? whole)
let cwd = input.cwd

for (const words of commandsOf(command)) {
  while (words.length && (/^\w+=/.test(words[0]) || ['sudo', 'command', 'env', '('].includes(words[0]))) {
    const [name, value] = words.shift().split(/=(.*)/s)
    if (value !== undefined) values[name] = filled(value)
  }
  const [program, ...args] = words.map(filled)
  if (program === 'cd' && args[0]) cwd = resolve(cwd, args[0])

  if (program === 'git') {
    const at = args.findIndex((a) => a === 'add' || a === 'commit')
    if (at < 0) continue
    const folder = args[0] === '-C' ? resolve(cwd, args[1]) : cwd
    const given = args.slice(at + 1)
    const adding = args[at] === 'add'
    const all = given.some((a) => ALL.includes(a) || (!adding && /^-[a-z]*a/.test(a)))
    const covers = (path) => all || given.some((a) => !a.startsWith('-') && !relative(resolve(folder, a), path).startsWith('..'))
    const seen = dataInGit(folder).filter(({ staged, tracked, path }) => (adding ? covers(path) : staged || (tracked && covers(path))))
    const named = adding ? given.filter((a) => DATA.test(a)) : []
    const found = [...new Set([...seen.map(({ path }) => relative(folder, path)), ...named])]
    if (found.length)
      decide('deny', `Traces and logs can hold customer data and must never be committed: ${found.join(', ')}. Leave these files where they are and name the other files to add one by one. Make test files with npm run gen:trace and gen:logs, outside the repository. Only the user can decide otherwise, and commit them by hand.`)
  }

  const removes = REMOVES.includes(program) || (program === 'find' && args.some((a, i) => a === '-delete' || (/^-(?:exec|ok)/.test(a) && REMOVES.includes(args[i + 1]))))
  if (!removes) continue
  const found = args.filter((a) => DATA.test(a) && !TEMPORARY.some((t) => resolve(cwd, a).startsWith(`${t}/`)))
  if (found.length) decide('ask', `This deletes, moves or changes ${found.join(', ')}. Files that the user gave for testing are only to be read. Allow it only for a file that is no longer needed.`)
}
