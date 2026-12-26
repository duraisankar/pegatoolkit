import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { inflate, listEntries, packedEntry } from '#shared/core/zip.ts'
import { nodeOf } from '#tools/logs/core/meaning.ts'
import { openLogs } from '#tools/logs/core/open.ts'

const zip = new Blob([readFileSync(new URL('../../public/demo-logs.zip', import.meta.url))])

it('the demo log opens, with errors to look at', async () => {
  const { log, skipped } = await openLogs([{ name: 'demo-logs.zip', blob: zip }])
  expect(skipped).toEqual([])
  expect(log.time.length).toBeGreaterThan(1000)
  expect(log.columns.user.strings.filter((u) => u.includes('@'))).toEqual(['anna.demo@example.com'])
  expect(nodeOf((await listEntries(zip))[0].name)).toBe('pega-web-7d9c5b6f4a-demo1')
})

it('the demo log names no real person or address', async () => {
  for (const entry of await listEntries(zip)) {
    const chunks: BlobPart[] = []
    for await (const chunk of inflate(await packedEntry(zip, entry), entry.size)) chunks.push(chunk)
    const text = await new Blob(chunks).text()
    const emails = text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/g) ?? []
    expect(new Set(emails.filter((e) => !e.startsWith('com.pega.')))).toEqual(new Set(['anna.demo@example.com']))
    // Private addresses, those reserved for documentation, and the version of Java.
    const addresses = new Set(text.match(/\b\d{1,3}(\.\d{1,3}){3}\b/g))
    expect([...addresses].filter((a) => !/^(10\.|203\.0\.113\.|198\.51\.100\.|21\.0\.13\.1$)/.test(a))).toEqual([])
  }
})
