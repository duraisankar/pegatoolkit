/** 1284 as 1,284 and 12900 as 12.9K. */
export function short(n: number): string {
  if (n < 10_000) return Number.isInteger(n) ? n.toLocaleString('en') : n.toLocaleString('en', { maximumFractionDigits: 2 })
  for (const [size, unit] of [[1e9, 'G'], [1e6, 'M'], [1e3, 'K']] as const) if (n >= size) return `${(n / size).toFixed(1).replace(/\.0$/, '')}${unit}`
  return String(n)
}
