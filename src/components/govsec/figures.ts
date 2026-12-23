import { TOP_SHARE, unchart, type Charted, type NationFile, type PlayerFile, type Report } from '@/govsec/report'
import { RULES } from '@/maps/battle'

import { count, hourWords, serverHour } from './words'

/**
 * What GovSec's charts draw, taken out of the report, and the words for
 * each figure. Pure. A report made before there were any figures for charts
 * has none of these: each is null or empty then, and its chart isn't drawn.
 */

export type Values = (number | null)[]

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const WEEKDAYS_SHORT = WEEKDAYS.map((day) => day.slice(0, 3))
export const WEEK = 168

/** The hour of the week (UTC) from Monday 00:00; 1 January 1970 was a Thursday. */
export const weekHourOf = (at: number) => (Math.floor(at / 3_600_000) + 72) % WEEK
/** "Saturday, 20:00 to 21:00 UTC". */
export const weekHourWords = (at: number) => `${WEEKDAYS[Math.floor(at / 24)]}, ${hourWords(at % 24)} to ${hourWords((at % 24) + 1)} UTC`

const DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' })
const DAY_SHORT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })
const LONG = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
export const dateWords = (day: string) => DAY.format(Date.parse(day))
export const dateShort = (day: string) => DAY_SHORT.format(Date.parse(day))
export const dateLong = (day: string) => LONG.format(Date.parse(day))
export const isMonday = (day: string) => new Date(day).getUTCDay() === 1

/** Shares are kept in thirty-fifths, so the smallest is said as what it may be: anything up to it. */
export const shareWords = (share: number) => (share > 0 && share < 0.03 ? 'under 3%' : `${Math.round(share * 100)}%`)
export const numberWords = (value: number) => value.toLocaleString('en-GB', { maximumFractionDigits: 1 })
/** Counts are kept up to 35. */
export const countWords = (value: number) => (value >= TOP_SHARE ? `${TOP_SHARE} or more` : String(value))

export const weekOf = (player: PlayerFile): Values | null => (player.week ? unchart(player.week, TOP_SHARE) : null)
export const dailyOf = (player: PlayerFile): Values | null => (player.daily ? unchart(player.daily, TOP_SHARE) : null)
export const countsOf = (charted: Charted | undefined): Values | null => (charted ? unchart(charted) : null)
export const chartDays = (report: Report): string[] => report.charts?.days ?? []
/** Whether the report's last day was still going when it was made. */
export const dayUnderWay = (report: Report): string | null => {
  const last = chartDays(report).at(-1)
  return last && last === new Date(report.at).toISOString().slice(0, 10) ? last : null
}

export const mostIn = (values: Values) => Math.max(0, ...values.map((value) => value ?? 0))

/** Several weeks (or runs of days) as one: added up, or the least of them at each point. Null where any wasn't read. */
export const together = (all: Values[], how: 'sum' | 'least'): Values =>
  (all[0] ?? []).map((_, at) => {
    const here = all.map((values) => values[at])
    if (here.some((value) => value === null || value === undefined)) return null
    return how === 'sum' ? (here as number[]).reduce((sum, value) => sum + value, 0) : Math.min(...(here as number[]))
  })

/** The hours of the day (UTC) a battle session starts at, as the server's clock now stands. */
export const sessionHoursUtc = (now: number): number[] =>
  Array.from({ length: 24 }, (_, hour) => hour).filter((hour) => (RULES.sessionHours as readonly number[]).includes(serverHour(hour, now)))

/** How a nation did at one session, day by day: the most of it online at once. */
export const historyOf = (nation: NationFile, hour: number): Values | null => countsOf(nation.history?.find((one) => one.hour === hour)?.most)

/** The last seven sessions read against all before them: is a nation turning up more, or less? */
export function lately(history: Values): { last: number; before: number } | null {
  const read = history.filter((value) => value !== null)
  if (read.length < 14) return null
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
  return { last: mean(read.slice(-7)), before: mean(read.slice(0, -7)) }
}

/** The names behind an hour of the week or a day: those with figures and any share of it, the most first. */
export function onAt(players: PlayerFile[], at: { hour: number } | { day: number }): { player: PlayerFile; share: number }[] {
  return players
    .flatMap((player) => {
      const share = ('hour' in at ? weekOf(player)?.[at.hour] : dailyOf(player)?.[at.day]) ?? 0
      return share ? [{ player, share }] : []
    })
    .sort((a, b) => b.share - a.share || a.player.name.localeCompare(b.player.name))
}

/** What an hour of the week rests on. */
export const weekBasis = (report: Report) => {
  const [each, weeks] = [Math.round(report.online.readings / WEEK), Math.max(1, Math.round(report.online.days / 7))]
  return `each hour from about ${count(each, 'reading')} over ${count(weeks, 'week')}`
}
