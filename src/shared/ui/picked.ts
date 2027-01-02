/** The files that were just chosen. Empties the input, as the browser would otherwise say nothing when the same file is chosen again, such as after it changed. */
export function picked(input: HTMLInputElement): File[] {
  const files = [...input.files!]
  input.value = ''
  return files
}
