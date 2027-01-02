import { explain } from '../core/failure.ts'
import { notices } from './notices.svelte.ts'

/**
 * Copies text, and says how that went. `what` completes "Copied …", and `make` gives the text, which may still have to be read.
 * Only the window in use may copy, and it is also where the user looks.
 * Gives the notice that it worked, for `CopyButton.svelte`, or null when it did not.
 */
export async function copy(what: string, make: () => string | Promise<string>, failures: Parameters<typeof explain>[1], win: Window = window): Promise<number | null> {
  const shownIn = win === window ? null : win
  let text: string
  try {
    text = await make()
  } catch (e) {
    notices.failed(explain(e as Error, failures), 'copy', shownIn)
    return null
  }
  try {
    await win.navigator.clipboard.writeText(text)
  } catch {
    notices.failed('The browser did not allow copying.', 'copy', shownIn)
    return null
  }
  return notices.done(`Copied ${what}`, 'copy', shownIn)
}
