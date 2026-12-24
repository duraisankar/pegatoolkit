import { describe, expect, it } from 'vitest'
import { toLogged, toShown, type Zones } from '#tools/logs/core/zone.ts'

const ms = (text: string) => Date.parse(`${text.replace(' ', 'T')}Z`)
const text = (at: number) => new Date(at).toISOString().replace('T', ' ').slice(0, 16)
const show = (time: string, written: string, shown: string) => text(toShown(ms(time), { written, shown }))

describe('showing times in another zone', () => {
  it('leaves times as they are until a zone is chosen', () => {
    expect(show('2026-01-05 09:00', 'Asia/Tokyo', '')).toBe('2026-01-05 09:00')
    expect(show('2026-10-25 02:30', 'Europe/Amsterdam', 'Europe/Amsterdam')).toBe('2026-10-25 02:30')
  })
  it.each([
    ['2026-01-05 09:00', 'UTC', 'Europe/Amsterdam', '2026-01-05 10:00'],
    ['2026-07-05 09:00', 'UTC', 'Europe/Amsterdam', '2026-07-05 11:00'],
    ['2026-01-05 20:00', 'UTC', 'Asia/Kolkata', '2026-01-06 01:30'],
    ['2026-01-05 09:00', 'America/New_York', 'UTC', '2026-01-05 14:00'],
    ['2026-01-05 09:00', 'America/New_York', 'Asia/Kolkata', '2026-01-05 19:30'],
  ])('%s in %s is, in %s, %s', (time, written, shown, there) => {
    expect(show(time, written, shown)).toBe(there)
  })
  it('follows the clocks on the day they change', () => {
    expect(['00:59', '01:00'].map((t) => show(`2026-03-29 ${t}`, 'UTC', 'Europe/Amsterdam').slice(11))).toEqual(['01:59', '03:00'])
    expect(['00:59', '01:00'].map((t) => show(`2026-10-25 ${t}`, 'UTC', 'Europe/Amsterdam').slice(11))).toEqual(['02:59', '02:00'])
    expect(['01:59', '03:00'].map((t) => show(`2026-03-29 ${t}`, 'Europe/Amsterdam', 'UTC').slice(11))).toEqual(['00:59', '01:00'])
    // The hour from two comes twice; it is taken as the first one.
    expect(['02:30', '03:00'].map((t) => show(`2026-10-25 ${t}`, 'Europe/Amsterdam', 'UTC').slice(11))).toEqual(['00:30', '02:00'])
  })
  it('goes back to the time of the log', () => {
    const z: Zones = { written: 'America/New_York', shown: 'Asia/Kolkata' }
    for (let at = ms('2026-01-01 00:07'); at < ms('2026-12-31 00:00'); at += 7 * 3_600_000 + 1) {
      if (toShown(at, z) === toShown(at + 3_600_000, z) || text(at) < '2026-03-08 03' === text(at) > '2026-03-08 02') continue // an hour that did not exist
      if (text(at).startsWith('2026-11-01 01')) continue // an hour that came twice
      expect(toLogged(toShown(at, z), z)).toBe(at)
    }
  })
})
