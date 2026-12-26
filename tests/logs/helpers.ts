import { Engine, type Request, type Result } from '#tools/logs/core/engine.ts'
import { openLogs } from '#tools/logs/core/open.ts'

interface Parts { thread?: string; tab?: string; tenant?: string; app?: string; logger?: string; level?: string; ctx?: string; req?: string; user?: string } // prettier-ignore
/** A line as Pega's log layout writes it: padded, and cut on the left. */
export function line(time: string, message: string, p: Parts = {}): string {
  const fit = (s: string, n: number) => s.slice(-n).padStart(n)
  return `2026-01-05 ${time} [${fit(p.thread ?? 'http-nio-8080-exec-1', 20)}] [${fit(p.tab ?? 'STANDARD', 10)}] [${fit(p.tenant ?? '', 20)}] [${fit(p.app ?? '', 20)}] (${fit(p.logger ?? 'com.example.Demo', 30)}) ${(p.level ?? 'INFO').padEnd(5)} ${p.ctx ?? ''} ${p.req ?? ''} ${p.user ?? ''} - ${message}`
}
export const REQ = 'HDEMO00000000000000000000000000001'
export const STACK = [
  'java.lang.RuntimeException: Outer',
  '\tat com.pegarules.generated.activity.ra_action_loadorder_0123456789abcdef0123456789abcdef.step3_circum0(ra_action_loadorder_0123456789abcdef0123456789abcdef.java:12)',
  '\tat com.pegarules.generated.model.ra_model_setdefaults_0123456789abcdef0123456789abcdef.perform(x.java:3)',
  '\tat java.base/java.lang.Thread.run(Thread.java:1583)',
  'Caused by: java.net.ConnectException: Connection refused',
  '\t... 9 more',
]
export const HASH = 'The EXCEPTION-HASH generated for this exception is: abc123'

export const open = async (files: Record<string, string>) => {
  const { log, sources, skipped } = await openLogs(Object.entries(files).map(([name, text]) => ({ name, blob: new Blob([text]) })))
  return { log, sources, skipped, engine: new Engine(log) }
}
export const ask = (e: Engine, query = '', more: Partial<Request> = {}): Promise<Result> => e.search({ query, range: null, facets: [], bars: 100, ...more })
export const found = async (e: Engine, query: string) => {
  await ask(e, query)
  return Array.from(e.matched)
}
