import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkCopy } from '#shared/core/copying.ts'
import { FileError } from '#shared/core/zip.ts'
import { copy } from '#shared/ui/copy.ts'
import { notices } from '#shared/ui/notices.svelte.ts'

beforeEach(() => {
  vi.useFakeTimers()
  notices.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const shown = () => notices.list.map((n) => `${n.is}: ${n.text}`)

describe('notices', () => {
  it('that something worked go away by themselves, and others stay until they are dismissed', () => {
    notices.failed('Not saved.')
    notices.note('One is empty.')
    notices.done('Copied')
    vi.advanceTimersByTime(2900)
    expect(shown()).toHaveLength(3)
    vi.advanceTimersByTime(200)
    expect(shown()).toEqual(['failed: Not saved.', 'note: One is empty.'])
    vi.advanceTimersByTime(3_600_000)
    expect(shown()).toHaveLength(2)
    notices.close(notices.list[0].id)
    expect(shown()).toEqual(['note: One is empty.'])
  })

  it('with a long text stay longer', () => {
    notices.done('x'.repeat(100))
    vi.advanceTimersByTime(4900)
    expect(shown()).toHaveLength(1)
    vi.advanceTimersByTime(200)
    expect(shown()).toEqual([])
  })

  it('stay while they are held, and then for their whole time', () => {
    notices.done('Copied')
    vi.advanceTimersByTime(2000)
    notices.hold()
    vi.advanceTimersByTime(60_000)
    expect(shown()).toHaveLength(1)
    notices.release()
    vi.advanceTimersByTime(2900)
    expect(shown()).toHaveLength(1)
    vi.advanceTimersByTime(200)
    expect(shown()).toEqual([])
  })

  it('that something worked take the place of the last one, which does not end them early', () => {
    notices.done('Copied the name', 'copy')
    vi.advanceTimersByTime(2000)
    notices.done('Deleted it.', 'delete')
    expect(shown()).toEqual(['done: Deleted it.'])
    vi.advanceTimersByTime(2000)
    expect(shown()).toHaveLength(1)
  })

  it('do not leave an old failure beside a later success, or the same failure twice', () => {
    notices.failed('Not stored.', 'store')
    notices.failed('Refused.', 'copy')
    notices.failed('Refused.', 'copy')
    expect(shown()).toEqual(['failed: Not stored.', 'failed: Refused.'])
    notices.done('Copied', 'copy')
    expect(shown()).toEqual(['failed: Not stored.', 'done: Copied'])
    notices.drop('store')
    expect(shown()).toEqual(['done: Copied'])
  })

  it('about nothing in particular do not take the place of each other', () => {
    notices.failed('One.')
    notices.failed('Two.')
    expect(shown()).toEqual(['failed: One.', 'failed: Two.'])
  })

  it('go with the window that shows them', () => {
    const win = {} as Window
    notices.failed('Here.')
    notices.failed('There.', '', win)
    notices.leave(win)
    expect(shown()).toEqual(['failed: Here.'])
  })
})

describe('copying', () => {
  const says = { moved: 'Moved.', full: 'Full.', what: 'The file' }
  function clipboard(writeText: (text: string) => Promise<void>) {
    const win = { navigator: { clipboard: { writeText } } } as unknown as Window
    vi.stubGlobal('window', win)
    return win
  }

  it('says what was copied, and only once it is there', async () => {
    let end = () => {}
    const got: string[] = []
    clipboard((text) => new Promise((done) => (end = () => (got.push(text), done()))))
    const copied = copy('the path', async () => 'a > b', says)
    await vi.advanceTimersByTimeAsync(0)
    expect(shown()).toEqual([])
    end()
    await copied
    expect([got, shown()]).toEqual([['a > b'], ['done: Copied the path']])
  })

  it('never says that something was copied when it was not', async () => {
    clipboard(() => Promise.reject(new Error('no')))
    await copy('the path', () => 'a', says)
    expect(shown()).toEqual(['failed: The browser did not allow copying.'])
  })

  it('says why the text could not be read, and leaves the clipboard alone', async () => {
    const writeText = vi.fn(async () => {})
    clipboard(writeText)
    const gone = Object.assign(new Error(), { name: 'NotReadableError' })
    await copy('it', () => Promise.reject(gone), says)
    expect(shown()).toEqual(['failed: Moved.'])
    await copy('it', () => { throw new FileError('Damaged.') }, says) // prettier-ignore
    expect(shown()).toEqual(['failed: Damaged.'])
    await copy('it', () => (checkCopy(12e6, 10e6, 'Save it instead.'), ''), says)
    expect(shown()).toEqual(['failed: This is 12.0 MB of text, and up to 10 MB can be copied. Save it instead.'])
    expect(writeText).not.toHaveBeenCalled()
  })

  it('gives the notice only when it worked, so that a button says "Copied" no longer than it is true', async () => {
    clipboard(async () => {})
    const first = await copy('the name', () => 'a', says)
    expect(notices.has(first!)).toBe(true)
    const second = await copy('the path', () => 'b', says)
    expect([notices.has(first!), notices.has(second!)]).toEqual([false, true])
    clipboard(() => Promise.reject(new Error('no')))
    expect(await copy('the path', () => 'c', says)).toBe(null)
    expect(await copy('it', () => { throw new FileError('Damaged.') }, says)).toBe(null) // prettier-ignore
    expect(notices.has(second!)).toBe(false)
    clipboard(async () => {})
    const last = await copy('the name', () => 'a', says)
    vi.advanceTimersByTime(3100)
    expect(notices.has(last!)).toBe(false)
  })

  it('is said in the window where it was done', async () => {
    clipboard(async () => {})
    const other = { navigator: { clipboard: { writeText: async () => {} } } } as unknown as Window
    await copy('here', () => 'a', says)
    expect(notices.list[0].window).toBe(null)
    await copy('there', () => 'a', says, other)
    expect(notices.list[0].window).toBe(other)
  })
})
