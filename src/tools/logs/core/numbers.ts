/** Numbers as logs write them. */

/** With commas between thousands, as in 1,234.5 or 12,34,567. */
const GROUPED = /^-?[1-9]\d{0,2}(?:,\d{2,3})*,\d{3}(?:\.\d+)?$/
/** Any other comma stands before decimals. */
const PLAIN = /^[-+]?\d*[.,]?\d+$/

/** The number that a text is, or NaN. */
export function readNumber(text: string): number {
  const s = text.trim()
  if (GROUPED.test(s)) return Number(s.replaceAll(',', ''))
  return PLAIN.test(s) ? Number(s.replace(',', '.')) : NaN
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Whether a value is on the side of the wanted one that a sign says. A blank one never is. */
export function compare(value: string | number | null, sign: string, wanted: string): boolean {
  if (value === null || value === '') return false
  const [a, b] = [typeof value === 'number' ? value : readNumber(value), readNumber(wanted)]
  const sides = sign === '<' || sign === '<=' || sign === '>' || sign === '>='
  // A text such as NA is neither above nor below a number.
  if (sides && Number.isNaN(a) && !Number.isNaN(b)) return false
  const order = Number.isNaN(a) || Number.isNaN(b) ? collator.compare(String(value), wanted) : a - b
  if (sign === '=' || sign === '==') return order === 0
  if (sign === '!=') return order !== 0
  if (sign === '<') return order < 0
  if (sign === '<=') return order <= 0
  return sign === '>' ? order > 0 : order >= 0
}
