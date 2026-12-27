/**
 * Showing times in another time zone. A log says what a clock showed and not
 * where it was, so the zone it was written in is chosen too. Everywhere else a
 * time is the log's own clock, read as UTC; it is changed only to be shown.
 */
export interface Zones {
  /** The zone to show times in, or empty for times as the log has them. */
  shown: string
  /** The zone the log was written in. */
  written: string
}

/** A time as the log writes it. */
export const stamp = (ms: number) => new Date(ms).toISOString().replace('T', ' ').replace('.', ',').slice(0, 23)

const STAMP = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:[.,:](\d{1,3}))?)?)?/
/** The time that a text starts with, such as `2026-01-05 09:00:00,123` or a part of it from the left. NaN when it is none. */
export function readStamp(text: string): number {
  const m = STAMP.exec(text)
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), +(m[7] ?? '').padEnd(3, '0')) : NaN
}

/** Whether this browser knows a zone. */
export function isZone(zone: unknown): zone is string {
  try {
    return typeof zone === 'string' && zone !== '' && new Intl.DateTimeFormat('en-US', { timeZone: zone }) !== null
  } catch {
    return false
  }
}

const DAY = 86_400_000
const QUARTER = 900_000 // Clocks change at a quarter of an hour, so one answer holds for all of it.

const zones = new Map<string, (ms: number) => number>()
/** How far the clocks in a zone are ahead of UTC at a moment, ms. */
function ahead(zone: string): (ms: number) => number {
  let of = zones.get(zone)
  if (of) return of
  const format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
  const known = new Map<number, number>()
  of = (ms) => {
    const at = Math.floor(ms / QUARTER) * QUARTER
    let by = known.get(at)
    if (by === undefined) {
      const p = Object.fromEntries(format.formatToParts(at).map(({ type, value }) => [type, Number(value)]))
      known.set(at, (by = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at))
    }
    return by
  }
  zones.set(zone, of)
  return of
}

/** What a clock in one zone shows when a clock in another shows `ms`. */
function convert(ms: number, from: string, to: string): number {
  if (from === to) return ms
  // Clocks may change that day. An hour that comes twice is taken as the first one.
  const of = ahead(from)
  const [before, after] = [of(ms - DAY), of(ms + DAY)]
  const utc = ms - (of(ms - before) !== before && of(ms - after) === after ? after : before)
  return utc + ahead(to)(utc)
}

/** A time of the log as it is shown. */
export const toShown = (ms: number, z: Zones) => (z.shown ? convert(ms, z.written, z.shown) : ms)
/** A time that was read off the screen as the log has it. */
export const toLogged = (ms: number, z: Zones) => (z.shown ? convert(ms, z.shown, z.written) : ms)
