import { cell } from '../core/export.ts'
import type { Table } from '../core/pipe.ts'
import { stamp } from '../core/zone.ts'
import { shown } from './format.ts'

/** A result table as CSV, with times as they are shown. */
export function tableCsv(t: Table): Blob {
  const line = (cells: string[]) => cells.map(cell).join(',') + '\r\n'
  const text = (v: string | number | null, type: string) => (v === null ? '' : type === 'time' ? stamp(shown(v as number)) : String(v))
  // Numbers are the log's own or counted here, so a minus sign is no formula.
  const row = (r: Table['rows'][number]) => r.map((v, i) => (typeof v === 'number' && t.columns[i].type !== 'time' ? String(v) : cell(text(v, t.columns[i].type)))).join(',') + '\r\n'
  return new Blob(['\ufeff', line(t.columns.map((c) => c.name)), ...t.rows.map(row)], { type: 'text/csv' })
}
