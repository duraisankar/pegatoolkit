// Writes a synthetic trace: node scripts/gen-trace.ts <out.xml> [sizeMB=50] [avgEventBytes=2000]
import { createWriteStream } from 'node:fs'
import { once } from 'node:events'

const [out, mb = '50', avg = '2000'] = process.argv.slice(2)
if (!out) throw new Error('usage: gen-trace.ts <out.xml> [sizeMB] [avgEventBytes]')
const target = Number(mb) * 1e6
let seed = 42
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]

const row = (i: number) => `<rowdata REPEATINGINDEX="${i}"><pxObjClass>Demo-Data-Item</pxObjClass><pyLabel>Item &amp; label ${i}</pyLabel><pyNote>${'lorem ipsum dolor '.repeat(4)}</pyNote></rowdata>`
const rows = Array.from({ length: 400 }, (_, i) => row(i + 1))
const file = createWriteStream(out)
let buf: string[] = []
let bytes = 0
let seq = 0
let ms = Date.UTC(2026, 0, 5, 9)

function event(type: string, name: string, interaction: number, fields: string, attrs = '') {
  const stamp = new Date((ms += Math.floor(rnd() * 3))).toISOString().replace(/[-:]/g, '').replace('Z', ' GMT')
  const n = Math.min(400, Math.floor((rnd() * 2 * Math.max(0, Number(avg) - 600)) / 190))
  const page = `<PrimaryPageName>pyWorkPage</PrimaryPageName><PrimaryPageContent><pagedata><pxObjClass>Demo-Work</pxObjClass>${rnd() < 0.01 ? '<PZ__ERROR DATAFLD="pxObjClass">(Demo-Work)Class-Bad</PZ__ERROR>' : ''}<pxResults REPEATINGTYPE="PageList">${rows.slice(0, n).join('')}</pxResults></pagedata></PrimaryPageContent>`
  const s = `<TraceEvent sequence="${seq}" ${attrs}><Sequence>${seq++}</Sequence><DateTime>${stamp}</DateTime><EventType>${type}</EventType><EventName>${name}</EventName><Interaction>${interaction}</Interaction><ThreadName>STANDARD</ThreadName><RequestorID>HDEMO1</RequestorID>${fields}${page}</TraceEvent>`
  buf.push(s)
  bytes += s.length
}

function activity(depth: number, interaction: number) {
  const name = pick(['pyStartCase', 'pxLoadPage', 'pyDefault', 'SaveOrder', 'GetCustomer', 'ValidateCart'])
  const attrs = `inskey="RULE-OBJ-ACTIVITY DEMO-WORK ${name.toUpperCase()} #20260101T000000.000 GMT" keyname="Demo-Work.${name}" rsname="Demo" rsvers="01-01-${10 + Math.floor(rnd() * 5)}"`
  const key = `<EventKey>RULE-OBJ-ACTIVITY DEMO-WORK ${name.toUpperCase()} #20260101T000000.000 GMT</EventKey>`
  event('Activity Begin', 'Activity Begin', interaction, key, attrs)
  const start = ms
  const steps = 1 + Math.floor(rnd() * 5)
  for (let s = 1; s <= steps; s++) {
    const method = pick(['Obj-Open', 'Property-Set', 'Call', 'Page-New', 'Obj-Save', 'Java'])
    const f = `${key}<ActivityNumber>${depth}</ActivityNumber><StepNumber>${s}</StepNumber><StepMethod>${method}</StepMethod><ParameterPageName>=unnamed=</ParameterPageName><ParameterPageContent><pagedata><OrderID>O-${s}</OrderID><Mode>${method}</Mode></pagedata></ParameterPageContent>${s === 1 ? '<LocalVariables><pagedata><pageName>pyWorkPage</pageName><count>1</count></pagedata></LocalVariables>' : ''}`
    event('Step Begin', 'Step Begin', interaction, f, attrs)
    const began = ms
    if (rnd() < 0.5) {
      // Now and then a loop runs the same query for each item.
      const note = `Query ${Math.floor(rnd() * 3000)}`
      for (let k = rnd() < 0.05 ? 5 + Math.floor(rnd() * 40) : 1; k > 0; k--) {
        const q = Math.floor(rnd() ** 6 * 900)
        ms += q // Pega stamps a query as it finishes
        event('DB Query', 'SQL', interaction, `<Elapsed>${q}</Elapsed><DBTNote>${note}</DBTNote><DBTSQL>select * from t where a &lt; ?</DBTSQL>`)
      }
    }
    if (depth < 8 && rnd() < 0.35) activity(depth + 1, interaction)
    ms += Math.floor(rnd() * 5)
    const own = ms - began
    const status = rnd() < 0.002 ? 'Fail' : rnd() < 0.002 ? 'Warn' : 'Good'
    event('Step End', 'Step End', interaction, `${f}<mStepStatus>${status}</mStepStatus><Elapsed>${own}</Elapsed>`, attrs)
  }
  event('Activity End', 'Activity End', interaction, `${key}<Elapsed>${ms - start}</Elapsed>`, attrs)
}

buf.push('<tracelog>')
for (let i = 1; bytes < target; i++) {
  event('Interaction', 'Interaction Begin', i, '<InteractionBytes>10</InteractionBytes><InteractionQueryParam>pyActivity=Demo</InteractionQueryParam>')
  const start = ms
  for (let k = 0; k < 5; k++) activity(0, i)
  event('Interaction', 'Interaction End', i, `<Elapsed>${ms - start}</Elapsed>`)
  if (!file.write(buf.join(''))) await once(file, 'drain')
  buf = []
}
file.end('</tracelog>')
await once(file, 'finish')
console.log(`${seq} events, ${(bytes / 1e6).toFixed(0)} MB`)
