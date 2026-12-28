/**
 * Event type registry. Rules ported from the model/TraceEvent*.java classes of
 * pegasystems/pega-tracerviewer (Apache-2.0). To support a new event type, add
 * one entry here.
 */
export type Tone = 'plain' | 'rule' | 'db' | 'alert' | 'async'

export interface EventType {
  name: string
  /** Other EventType spellings that mean this type (case-insensitive). */
  aliases?: string[]
  tone: Tone
  /** Which field marks begin and end, and the values that do. */
  pair?: { by: 'eventName' | 'stepMethod'; begin: string[]; end: string[] }
  /** Begin and end have the same name, so others are no pair. Not known of every type. */
  pairByName?: boolean
  /** Types whose columns come from different elements than usual. */
  special?: 'interaction' | 'alert' | 'asyncLoad' | 'db' | 'action' | 'log' | 'dataPage'
}

const byName = (begin: string[], end: string[]) => ({ by: 'eventName' as const, begin, end })
const byMethod = (begin: string[], end: string[]) => ({ by: 'stepMethod' as const, begin, end })
const CHAIN_BEGIN = ['Forward Chaining Start', 'Backward Chaining Start']
const CHAIN_END = ['Forward Chaining End', 'Backward Chaining End']
const BEGIN_END = byMethod(['Begin'], ['End'])

const rule = (name: string, pair?: EventType['pair']): EventType => ({ name, tone: 'rule', pair })
const db = (name: string): EventType => ({ name, tone: 'db', special: 'db' })
const log = (name: string, aliases?: string[]): EventType => ({ name, aliases, tone: 'rule', special: 'log' })

export const EVENT_TYPES: EventType[] = [
  { name: 'Unknown', tone: 'plain' }, // index 0: shown under the file's own type name
  { name: 'Access Denied', tone: 'plain' },
  {
    name: 'Activity',
    aliases: ['Activity Begin', 'Activity End'],
    tone: 'plain',
    pair: byName(['Activity Begin'], ['Activity End']),
    pairByName: true,
  },
  { name: 'Step', aliases: ['Step Begin', 'Step End'], tone: 'plain', pair: byName(['Step Begin'], ['Step End']), pairByName: true },
  {
    name: 'Data Transform',
    aliases: ['Data Transform Begin', 'Data Transform End'],
    tone: 'plain',
    pair: byName(['Data Transform Begin'], ['Data Transform End']),
    pairByName: true,
  },
  {
    name: 'Action',
    aliases: ['Action Begin', 'Action End'],
    tone: 'plain',
    special: 'action',
    pair: byName(['Action Begin'], ['Action End']),
    pairByName: true,
  },
  { name: 'Exception', tone: 'plain' },
  { name: 'When', aliases: ['When Begin', 'When End'], tone: 'plain', pair: byName(['When Begin'], ['When End']), pairByName: true },
  { name: 'Async DP Load', tone: 'async', special: 'asyncLoad' },
  { name: 'ADP Load', tone: 'async', special: 'asyncLoad' },
  rule('Adaptive Model'),
  { name: 'Alert', tone: 'alert', special: 'alert' },
  { name: 'Asynchronous Activity', tone: 'async' },
  rule('AutoPopulate Properties'),
  { name: 'CaseType', tone: 'plain', pair: byName(['CaseType Start'], ['CaseType End']) },
  {
    ...rule('Data Flow', byName(['Data Flow Begin', 'Data Flow Start'], ['Data Flow End', 'Data Flow Fail'])),
    aliases: ['Data Flow Start', 'Data Flow Begin', 'Data Flow End', 'Data Flow Fail'],
  },
  {
    name: 'Data Pages',
    tone: 'plain',
    special: 'dataPage',
    pair: byMethod(['Data Page Load Begin'], ['Data Page Load End']),
  },
  log('DataSync', ['Data Sync']),
  db('DB Cache'),
  db('DB Query'),
  log('Debug'),
  rule('Decision Data', BEGIN_END),
  rule('Decision Parameters', BEGIN_END),
  rule('Declare Collection'),
  rule('Declare Constraint', byMethod(CHAIN_BEGIN, CHAIN_END)),
  rule('Declare DecisionMap', BEGIN_END),
  rule('Declare DecisionTable', BEGIN_END),
  rule('Declare DecisionTree', BEGIN_END),
  rule('Declare Expression', byMethod(CHAIN_BEGIN, CHAIN_END)),
  rule('Declare Index'),
  rule('Declare OnChange', byMethod(['Forward Chaining Start'], ['Forward Chaining End'])),
  rule('Declare Pages'),
  rule('Declare Trigger'),
  rule('Flow'),
  rule('Free Text Model', byMethod(['Start'], ['End'])),
  { ...rule('Interaction', byName(['Interaction Begin'], ['Interaction End'])), special: 'interaction' },
  rule('Linked Page Hit'),
  rule('Linked Page Miss'),
  rule('Locking'),
  log('Log Messages'),
  db('Named Transactions'),
  rule('Parse Rules', byName(['Parse Start'], ['Parse End'])),
  rule('Predictive Model', byMethod(['Begin'], ['End', 'Fail'])),
  rule('Proposition Filter'),
  rule('Push Notifications'),
  rule('Query Resolution'),
  rule('Queue Processing'),
  { name: 'Reference Properties', tone: 'plain' },
  rule('Rule Coverage'),
  rule('Scorecard', byName(['Begin'], ['End'])),
  rule('Service Mapping', byName(['Mapping Begin'], ['Mapping End'])),
  rule('Services', byName(['Service Start'], ['Service End'])),
  rule('SOAP Messages'),
  rule('Strategy', byName(['Component Begin', 'Begin', 'Strategy Begin'], ['Component End', 'End', 'Strategy End'])),
  { ...rule('Stream Rules', byMethod(['Stream Begin'], ['Stream End'])), pairByName: true },
  rule('Unit Test Case', byName(['Unit Test Case Begin'], ['Unit Test Case End'])),
  rule('Automation'),
  {
    name: 'GenAI',
    aliases: ['Agent Execution Begin', 'Agent Execution End'],
    tone: 'plain',
    pair: byName(['Agent Execution Begin'], ['Agent Execution End']),
  },
  rule('View Rules'),
]

const lookup = new Map<string, number>()
EVENT_TYPES.forEach((t, i) => {
  for (const n of [t.name, ...(t.aliases ?? [])]) lookup.set(n.toLowerCase(), i)
})

/** Registry index for an EventType value, or 0 when unknown. */
export const eventTypeIndex = (name: string): number => lookup.get(name.toLowerCase()) ?? 0

export const SINGLE = 0
export const BEGIN = 1
export const END = 2

export function pairKind(type: EventType, eventName: string, stepMethod: string): 0 | 1 | 2 {
  if (!type.pair) return SINGLE
  // Real traces mix case ("BEGIN", "Begin"), so compare without it.
  const v = (type.pair.by === 'eventName' ? eventName : stepMethod).toLowerCase()
  const is = (s: string) => s.toLowerCase() === v
  return type.pair.begin.some(is) ? BEGIN : type.pair.end.some(is) ? END : SINGLE
}
