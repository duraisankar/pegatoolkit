// Writes synthetic logs, for each node a PegaRULES log and small alert, security event and data flow logs: node scripts/gen-logs.ts <folder> [sizeMB=20] [nodes=4]
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { join } from 'node:path'

const [out, mb = '20', nodeCount = '4'] = process.argv.slice(2)
if (!out) throw new Error('usage: gen-log.ts <folder> [sizeMB] [nodes]')
let seed = 7
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]
const int = (n: number) => Math.floor(rnd() * n)
const text = (n: number, letters: string) => Array.from({ length: n }, () => letters[int(letters.length)]).join('')
const id = (kind: string) => kind + text(33, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')
const hex = (n: number) => text(n, '0123456789abcdef')
const fit = (s: string, n: number) => s.slice(-n).padStart(n)

const USERS = ['anna.demo', 'bo.demo', 'chris.demo', 'dana.demo', 'eli.demo']
const APPS = ['OrderDemo:01.02', 'ClaimsDemo:02.01', 'PegaRULES:8']
const people = Array.from({ length: 300 }, () => ({ req: id('H'), user: pick(USERS), app: pick(APPS), ip: `10.0.${int(4)}.${int(250)}` }))
const RULES = ['loadorder', 'savecustomer', 'pxcallconnector', 'validatecart', 'getaccounts'].map((name) => ({ name, hash: hex(32) }))
const CAUSES = ['java.net.ConnectException: Connection refused', 'java.net.SocketTimeoutException: Read timed out', 'org.postgresql.util.PSQLException: ERROR: duplicate key value violates unique constraint "orders_pk"']
const HASHES = Array.from({ length: 40 }, () => hex(64))
const stacks = Array.from({ length: 40 }, (_, k) => {
  const frames = Array.from({ length: 30 + int(60) }, (_, i) => {
    const r = pick(RULES)
    return i % 9 === 4
      ? `\tat com.pegarules.generated.activity.ra_action_${r.name}_${r.hash}.step${1 + int(9)}_circum0(ra_action_${r.name}_${r.hash}.java:${int(900)})`
      : `\tat com.pega.pegarules.session.internal.mgmt.${pick(['Executable', 'PRThreadImpl', 'StepRunner', 'Requestor'])}.${pick(['doActivity', 'invoke', 'run', 'perform'])}(Unknown Source)`
  })
  return [`com.pega.pegarules.pub.PRRuntimeException: ${pick(['Unable to call the service', 'Unable to save the case'])}`, ...frames, `Caused by: ${CAUSES[k % 3]}`, '\t... 41 more'].join('\n')
})

mkdirSync(out, { recursive: true })
let entries = 0
const nodes: string[] = []
for (let n = 0; n < Number(nodeCount); n++) {
  const tier = n % 3 === 2 ? 'batch' : 'web'
  const node = `pega-${tier}-7d9c5b6f4a-${text(5, 'bcdfghjklmnpqrstvwxz2456789')}`
  nodes.push(node)
  const file = createWriteStream(join(out, `${node}.pega-web-tomcat.PegaRULES.log`))
  let ms = Date.UTC(2026, 0, 5, 8) + int(60_000)
  let status = ms
  let threads = 180
  let free = 5e9
  const target = (Number(mb) * 1e6) / Number(nodeCount)
  let buf: string[] = []
  let bytes = 0
  const add = (level: string, logger: string, message: string, o: { thread?: string; app?: string; ctx?: string; req?: string; user?: string } = {}) => {
    const stamp = new Date(ms).toISOString().replace('T', ' ').replace('.', ',').slice(0, 23)
    const s = `${stamp} [${fit(o.thread ?? 'PegaRULES-Batch-' + int(9), 20)}] [${fit(pick(['STANDARD', 'STANDARD', 'TABTHREAD1']), 10)}] [${fit('', 20)}] [${fit(o.app ?? '', 20)}] (${fit(logger, 30)}) ${level.padEnd(5)} ${o.ctx ?? ''} ${o.req ?? ''} ${o.user ?? ''} - ${message}\n`
    buf.push(s)
    bytes += s.length
    entries++
  }
  add('INFO', 'internal.web.servlet.WebAppLifeCycleListener', 'System Start Date: Mon Jan 05 08:00:00 GMT 2026', { thread: 'main' })
  const pace = 36_000_000 / (target / 420) // ten hours, whatever the size
  while (bytes < target) {
    const burst = Math.sin(ms / 3e6) > 0.93
    ms += rnd() * 2 * pace * (burst ? 0.3 : 1.1)
    const p = pick(people)
    const web = { thread: `http-nio-8080-exec-${int(200)}`, app: p.app, req: p.req, user: p.user, ctx: `${node}|${p.ip}|Rest|application|v2|${pick(['cases_var', 'data_views_var', 'assignments_var_actions'])}${'0a'.repeat(16)}|${id('A')}` }
    const at = rnd()
    if (ms - status > 300_000) {
      status = ms
      threads += int(9) - 4
      free = free < 1.2e9 ? 6e9 : free - rnd() * 6e8
      add('INFO', 'AgentConfiguration', `\nSystem date: x\nTotal memory: ${(8589934592).toLocaleString('en')}\nFree memory: ${Math.round(free).toLocaleString('en')}\nRequestor count: ${40 + int(8)}\nShared pages memory usage: 0%\nCurrent number of threads: ${threads}`, { thread: 'PegaRULES-MasterAgent' })
    } else if (at < (burst ? 0.12 : 0.02)) {
      const k = int(stacks.length)
      add('ERROR', 'com.pega.pegarules.integration.engine.internal.connect.rest.RESTConnector', `Unable to complete case C-${int(9000)}\n${stacks[k]}`, web)
      add('ERROR', 'com.pega.pegarules.integration.engine.internal.connect.rest.RESTConnector', `The EXCEPTION-HASH generated for this exception is: ${HASHES[k]}`, web)
    } else if (at < 0.1) add('WARN', 'com.pega.pegarules.session.internal.mgmt.DeclarativePageUtilsImpl', `Required parameter 'OrderID' for data page 'D_Order' is missing, took ${int(900)} ms`, web)
    else if (at < 0.6) add('INFO', 'com.pega.pegarules.integration.engine.internal.connect.rest.RESTConnector', `HTTP Request: GET https://shop.example/api/orders/${int(1e6)} took ${int(rnd() ** 4 * 9000)} ms`, web)
    else if (at < 0.8) add('INFO', 'com.pega.pegarules.exec.internal.queue.QueueProcessor', `Processed item ${int(1e6)} of queue OrderEvents`, { req: id('B'), app: 'PegaRULES:8' })
    else add('DEBUG', 'com.pega.pegarules.session.internal.authorization.AccessChecker', `Checking access of ${p.user} to ${pick(RULES).name}`, web)
    if (buf.length > 5000) {
      if (!file.write(buf.join(''))) await once(file, 'drain')
      buf = []
    }
  }
  file.end(buf.join(''))
  await once(file, 'finish')
}

// The other logs of each node, laid out as in Pega Cloud.
const ALERTS: [id: string, limit: number, text: (ms: string) => string][] = [
  ['PEGA0001', 1000, (ms) => `HTTP interaction has exceeded the elapsed time alert threshold of 1,000 ms: ${ms} ms.`],
  ['PEGA0005', 500, (ms) => `Database operation took more than the threshold of 500 ms: ${ms} ms\tSQL: SELECT "PC0".pyid AS "pyID" FROM data.orders "PC0" WHERE "PC0".status = ?`],
  ['EXCP0001', 0, () => `[MSG][Unable to load the order][STACK][${pick(stacks).replaceAll('\n', '<CR>')}<CR>][EXCEPTION-HASH][${pick(HASHES)}]`],
]
const STATUSES = ['READY', 'PENDING_ASSIGNMENT', 'IN_PROGRESS', 'STOPPED']
for (const node of nodes) {
  const lines: Record<string, string[]> = { 'PegaRULES-ALERT': [], 'PegaRULES-SECURITYEVENT': [], PegaDATAFLOW: [] }
  for (let i = 0, ms = Date.UTC(2026, 0, 5, 8); i < 300; i++) {
    ms += int(240_000)
    const p = pick(people)
    const time = new Date(ms).toISOString().replace('T', ' ').replace('.', ',').slice(0, 23)
    const add = (log: string, level: string, logger: string, who: string, message: string) => {
      lines[log].push(`${time} [${fit(`http-nio-8080-exec-${int(200)}`, 20)}] [${fit('STANDARD', 10)}] [${fit('', 20)}] [${fit(p.app, 20)}] (${fit(logger, 30)}) ${level.padEnd(5)} ${who} - ${message}\n`)
      entries++
    }
    const who = `shop.example|${p.ip} ${p.req} ${p.user}`
    const [id, limit, text] = pick(ALERTS)
    const took = limit && limit + int(4000)
    const values = [`${time} GMT`, 8, id, took, limit, node, 'NA', 'NA', p.req, p.user, 'OrderDemo-Work', p.app, hex(32), 'N', int(90), p.req, i, 'http-nio-8080-exec-1', 'STANDARD', 'com.pega.pegarules.data.internal.access.DatabaseImpl', `shop.example|${p.ip}`, 'Activity=ReloadSection', `Rule-Obj-Activity:${pick(RULES).name}`, 'NA', 'NA', 'false', 'NA', '', 'NA', 'pxRDBIOCount=11;pxRDBIOElapsed=0.04', 'OrderDemo-Work-Order', 'pyWorkPage', 'NA', 'NA', 'NA', 'NA']
    add('PegaRULES-ALERT', 'ALERT', 'com.pega.pegarules.data.internal.access.DatabaseImpl', who, [...values, text(took.toLocaleString('en')), ''].join('*'))
    const failed = rnd() < 0.2
    add('PegaRULES-SECURITYEVENT', 'INFO', 'com.pega.pegarules.session.internal.mgmt.SecurityEventLogger', who, JSON.stringify({ appName: p.app.split(':')[0], eventCategory: 'Authentication event', eventType: pick(['Login', 'Logoff']), id: hex(32), ipAddress: p.ip, ...(failed && { message: 'The password is not right' }), nodeID: node, operatorID: p.user, outcome: failed ? 'Failure' : 'Success', tenantID: 'shared', timeStamp: 'x' }))
    const at = int(3)
    add('PegaDATAFLOW', 'INFO', '.DataFlowDiagnosticsFileLogger', '  ', JSON.stringify({ type: '.RunStatusTransitionMessage', senderNodeId: node, timestamp: ms, messageId: hex(32), runId: pick(['OrderEvents', 'OrderIndexer']), previousStatus: STATUSES[at], newStatus: STATUSES[at + 1], originator: 'AssignPartitionsTask', reason: 'Run is in progress' }))
  }
  for (const [log, all] of Object.entries(lines)) writeFileSync(join(out, `${node}.pega-web-tomcat.${log}.log`), all.join(''))
}
console.log(`${entries} entries of ${nodeCount} nodes, ${mb} MB of PegaRULES logs`)
