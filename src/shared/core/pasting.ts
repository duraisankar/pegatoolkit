/** What a tool for text takes from the clipboard: only the text. Files are opened by choosing or dropping them, so that a picture can't take the place of what is there. */

/** Shown when there is something, but no text. */
export const ONLY_TEXT = 'Only text can be pasted here. To open a file, drop it on this page.'

/** The text, without what else the clipboard has, such as the picture that Excel adds to cells. Null when it has only other things. */
export function pastedText(data: Pick<DataTransfer, 'files' | 'getData'> | null): string | null {
  const text = data?.getData('text/plain') ?? ''
  const files = Array.from(data?.files ?? [], (f) => f.name)
  if (!files.length) return text
  // For files that were copied, the system gives their names as the text.
  const lines = text.split(/[\r\n]+/).filter((line) => line.trim())
  return lines.every((line) => files.includes(line.split(/[\\/]/).at(-1)!)) ? null : text
}
