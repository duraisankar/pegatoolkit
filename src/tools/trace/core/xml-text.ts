const NAMED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

export function unescapeXml(s: string): string {
  if (!s.includes('&')) return s
  return s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (name) return NAMED[name] ?? all
    const code = hex ? parseInt(hex, 16) : Number(dec)
    return code <= 0x10ffff ? String.fromCodePoint(code) : all
  })
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }

/** The spellings a query may have inside XML text: as typed, and escaped. */
export function searchVariants(query: string): string[] {
  const q = query.toLowerCase()
  return [
    ...new Set([
      q,
      q.replace(/[&<>]/g, (c) => ESCAPES[c]),
      q.replace(/[&<>"]/g, (c) => ESCAPES[c]),
      q.replace(/[&<>"']/g, (c) => ESCAPES[c]),
    ]),
  ]
}
