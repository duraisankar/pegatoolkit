/**
 * Runs check, test and build before Claude ends a turn in which files changed.
 *
 *   finish.mjs start   when a prompt comes in: notes what the files are like
 *   finish.mjs stop    when Claude wants to end: runs the checks if they differ
 *
 * So a turn that only answers a question costs nothing, and work in progress
 * that was there before is not taken for Claude's.
 */
import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHECKS = [['run', 'check'], ['test'], ['run', 'build']] // prettier-ignore
/** What the checks do not look at. */
const SKIPPED = /^(?:docs|\.claude|\.github)\/|\.md$/

const input = JSON.parse(readFileSync(0, 'utf8'))
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: input.cwd, encoding: 'utf8' }).trim()
const stateFile = join(tmpdir(), `pegatoolkit-finish-${input.session_id}.json`)
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null
const keep = (next) => writeFileSync(stateFile, JSON.stringify(next))

/** A commit leaves this as it is, since only the contents of the files count. */
function filesNow() {
  const hash = createHash('sha256').update(root)
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  for (const file of [...new Set(listed.split('\0'))].sort()) {
    if (!file || SKIPPED.test(file) || !existsSync(join(root, file))) continue
    hash.update(`\0${file}\0`)
    try {
      hash.update(readFileSync(join(root, file)))
    } catch (e) {
      if (e.code !== 'EISDIR') throw e // a repository in the folder
    }
  }
  return hash.digest('hex')
}

const run = (args) =>
  new Promise((done) => {
    const env = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' }
    execFile('npm', args, { cwd: root, env, maxBuffer: 1e8 }, (error, out, err) => done(error && `npm ${args.join(' ')} failed:\n${`${out}\n${err}`.trim().split('\n').slice(-60).join('\n')}`))
  })

const files = filesNow()
if (process.argv[2] === 'start') {
  // A turn that was interrupted did not get here with "ended", so what it changed is still to be checked.
  if (!state || state.ended) keep({ good: files, ended: false })
} else if (!state || files === state.good) {
  keep({ good: files, ended: true })
} else if (files === state.failed) {
  // Claude was told and changed nothing more, so it has a reason to end here.
  keep({ ...state, ended: false })
  console.log(JSON.stringify({ systemMessage: 'npm run check, npm test or npm run build still fails.' }))
} else {
  const failures = (await Promise.all(CHECKS.map(run))).filter(Boolean)
  if (failures.length === 0) keep({ good: files, ended: true })
  else {
    keep({ ...state, failed: files, ended: false })
    const reason = `${failures.join('\n\n')}\n\nFix the code. Do not loosen a test, or add to its allowed files, to make this pass. If you can't fix it, or it failed before your change, tell the user so and end.`
    console.log(JSON.stringify({ decision: 'block', reason }))
  }
}
