import type { Kind } from '../core/fields.ts'
import { toLogged, toShown } from '../core/zone.ts'
import { logs } from './state.svelte.ts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number) => String(n).padStart(2, '0')

/** What the clock shows at a time of the log, in the chosen zone. Read it as UTC. */
export const shown = (ms: number) => toShown(ms, logs.display.zones)

export function day(ms: number): string {
  const d = new Date(shown(ms))
  return `${MONTHS[d.getUTCMonth()]} ${two(d.getUTCDate())}`
}
export function clock(ms: number, step = 1): string {
  const text = new Date(shown(ms)).toISOString().slice(11, 23)
  return step >= 60_000 ? text.slice(0, 5) : step >= 1000 ? text.slice(0, 8) : text
}
export const when = (ms: number, step = 1) => `${day(ms)} ${clock(ms, step)}`

export function duration(ms: number): string {
  const units: [number, string][] = [[86_400_000, 'd'], [3_600_000, 'h'], [60_000, 'min'], [1000, 's']] // prettier-ignore
  const at = units.findIndex(([size]) => ms >= size)
  if (at < 0) return `${Math.round(ms)} ms`
  const [size, name] = units[at]
  const next = units[at + 1]
  const rest = next ? Math.floor((ms % size) / next[0]) : 0
  return `${Math.floor(ms / size)} ${name}${rest ? ` ${rest} ${next[1]}` : ''}`
}

/** 1284 as 1,284 and 12900 as 12.9K. */
export function short(n: number): string {
  if (n < 10_000) return Number.isInteger(n) ? n.toLocaleString('en') : n.toLocaleString('en', { maximumFractionDigits: 2 })
  for (const [size, unit] of [[1e9, 'G'], [1e6, 'M'], [1e3, 'K']] as const) if (n >= size) return `${(n / size).toFixed(1).replace(/\.0$/, '')}${unit}`
  return String(n)
}
export function bytes(n: number): string {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`
}
export const count = (n: number, one: string, many: string) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`

/** A round number at or above n, for the top of an axis. */
export function roundUp(n: number): number {
  if (n <= 1) return 1
  const unit = 10 ** Math.floor(Math.log10(n))
  return [1, 2, 2.5, 5, 10].map((m) => m * unit).find((v) => v >= n && Number.isInteger(v)) ?? 10 * unit
}

/** Times worth a label along an axis, about `target` of them: whole hours or days on the clock that is shown. */
export function timeTicks(from: number, to: number, target: number): { step: number; at: number[] } {
  const s = 1000
  const steps = [1, 5, 10, 50, 100, 500, s, 5 * s, 10 * s, 30 * s, 60 * s, 300 * s, 600 * s, 1800 * s, 3600 * s, 7200 * s, 10800 * s, 21600 * s, 43200 * s, 86400 * s, 172800 * s, 604800 * s]
  const step = steps.find((x) => (to - from) / x <= Math.max(1, target)) ?? steps[steps.length - 1]
  const at = new Set<number>() // two are the same when clocks skip an hour
  for (let t = Math.ceil(shown(from) / step) * step; t <= shown(to); t += step) at.add(toLogged(t, logs.display.zones))
  return { step, at: [...at] }
}
/** The day at midnight, else the time. */
export const tickLabel = (ms: number, step: number) => (shown(ms) % 86_400_000 === 0 ? day(ms) : clock(ms, step))

export const FILLS: Record<Kind, string> = { error: 'fill-level-error', warn: 'fill-level-warn', info: 'fill-level-info', debug: 'fill-level-debug' }
export const BARS: Record<Kind, string> = { error: 'bg-level-error', warn: 'bg-level-warn', info: 'bg-level-info', debug: 'bg-level-debug' }
export const KIND_LABELS: Record<Kind, string> = { error: 'Error', warn: 'Warning', info: 'Info', debug: 'Debug' }
/** Tint of a whole row, and ink of its level. */
export const ROW_TINTS = ['bg-bad-row', 'bg-warn-row', '', '']
export const INKS = ['text-bad', 'text-warn', 'text-soft', 'text-soft']
