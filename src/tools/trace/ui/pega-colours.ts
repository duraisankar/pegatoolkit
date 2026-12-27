import { EVENT_TYPES } from '../core/event-types.ts'
import { Flag, type Trace } from '../core/trace.ts'

/**
 * The colours of Pega's own Tracer, which rows of the table and the tree have unless they are coloured
 * by type. Its help names grey for activity processing, orange for flow, decision and declarative
 * rules, and light blue for the database and cache. Only cells show problems there, not whole rows.
 */
const ROWS = { plain: null, async: null, rule: 'bg-pega-rule', db: 'bg-pega-db', alert: 'bg-alert-row' }

/** The help has one grey, but the Tracer draws two: the darker one for odd rule numbers. So the steps of an activity stand apart from those of the one that called it. */
export function pegaRow(t: Pick<Trace, 'strings' | 'text' | 'typeIndex'>, row: number): string {
  const odd = /[13579]$/.test(t.strings[t.text.ruleNo[row]])
  return ROWS[EVENT_TYPES[t.typeIndex[row]].tone] ?? (odd ? 'bg-pega-odd' : 'bg-pega-even')
}

/** The status cell. A row of the tree has the flags of its begin and its end, so the worst comes first. */
export const pegaStatus = (flags: number): string =>
  flags & Flag.exception ? 'bg-pega-exception text-pega-on-exception' : flags & Flag.fail ? 'bg-pega-fail' : flags & Flag.warn ? 'bg-message' : ''
