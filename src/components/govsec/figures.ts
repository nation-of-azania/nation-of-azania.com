import { TOP_SHARE, unchart, type Charted, type NationFile, type PlayerFile, type Report } from '@/govsec/report'
import { RULES } from '@/maps/battle'

import { tieWords } from './places'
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

/** A web's rows, each tied to others by row number; `weight` is what a tie rests on. */
export type Web<T> = { rows: T[]; ties: { a: number; b: number; weight: number }[] }

/** In an order that keeps the tied near each other: each next is the one most tied to those just placed. Always the same for the same report. */
function ordered(ids: string[], ties: Map<string, Map<string, number>>): string[] {
  const total = (id: string) => [...(ties.get(id)?.values() ?? [])].reduce((sum, weight) => sum + weight, 0)
  const left = [...ids].sort((a, b) => total(b) - total(a) || a.localeCompare(b))
  const placed: string[] = []
  while (left.length) {
    let [best, most] = [0, -1]
    left.forEach((id, at) => {
      const pull = placed.slice(-4).reduce((sum, other, back) => sum + (ties.get(id)?.get(other) ?? 0) * (back + 1), 0)
      if (pull > most) [best, most] = [at, pull]
    })
    placed.push(...left.splice(best, 1))
  }
  return placed
}

/** What may tie two players: being online at the same time, company, or a side in battle. */
export type Bond = 'online' | 'company' | 'beside' | 'against'
/** Battles from which a side is a tie, whatever else the two are to each other. */
const BATTLES = 3
type Tied = { name: string; weight: number; words: string }
function tiedTo(player: PlayerFile, bond: Bond): Tied[] {
  if (bond === 'online') return (player.peers ?? []).map(({ name, readings, days, lift }) => ({ name, weight: readings, words: `${lift} times as often as by chance, ${count(readings, 'reading')} over ${count(days, 'day')}` }))
  return player.with.flatMap((tie) => {
    if (bond === 'company') return (tie.as ?? bond) === bond ? [{ name: tie.name, weight: tie.meetings === undefined ? tie.readings : tie.meetings + 2 * (tie.moved ?? 0), words: tieWords(tie) }] : []
    const battles = tie[bond] ?? 0
    return battles >= BATTLES ? [{ name: tie.name, weight: battles, words: `${count(battles, 'battle')}${tie.as === 'company' ? ', and they keep company outside them' : ''}` }] : []
  })
}
export type Pair = { a: PlayerFile; b: PlayerFile; weight: number; words: string }
/** Every two players tied so, once, whichever of their files says it. Only those with a file: `players`. */
function pairsOf(players: PlayerFile[], bond: Bond): Pair[] {
  const known = new Map(players.map((player) => [player.name, player]))
  const pairs = new Map<string, Pair>()
  for (const a of players)
    for (const { name, weight, words } of tiedTo(a, bond)) {
      const b = known.get(name)
      if (b) pairs.set([a.name, name].sort().join('\n'), { a, b, weight, words })
    }
  return [...pairs.values()]
}

function webOf<T>(ids: string[], rowOf: (id: string) => T, tied: Iterable<[string, string, number]>): Web<T> {
  const ties = new Map<string, Map<string, number>>()
  const list = [...tied]
  for (const [a, b, weight] of list)
    for (const [one, other] of [[a, b], [b, a]]) ties.set(one, (ties.get(one) ?? new Map<string, number>()).set(other, weight))
  const order = ordered(ids, ties)
  const at = new Map(order.map((id, index) => [id, index]))
  return { rows: order.map(rowOf), ties: list.map(([a, b, weight]) => ({ a: at.get(a)!, b: at.get(b)!, weight })) }
}

/** Two nations' players on at the same time are drawn from this many pairs: nearly every two have one. Any other tie is rare enough to be drawn from the first. */
export const NATION_PAIRS = 3
export type NationRow = { nation: string; own: number }

/** The nations abroad, tied by how many pairs of their players are. */
export function nationWeb(report: Report, bond: Bond): Web<NationRow> {
  const between = new Map<string, [string, string, number]>()
  const own = new Map<string, number>()
  for (const { a, b } of pairsOf(report.players.filter((player) => !player.ours), bond)) {
    if (!a.nation || !b.nation) continue
    if (a.nation === b.nation) own.set(a.nation, (own.get(a.nation) ?? 0) + 1)
    else {
      const [one, other] = [a.nation, b.nation].sort()
      const id = `${one}\n${other}`
      between.set(id, [one, other, (between.get(id)?.[2] ?? 0) + 1])
    }
  }
  const ties = [...between.values()].filter(([, , pairs]) => pairs >= (bond === 'online' ? NATION_PAIRS : 1))
  const ids = [...new Set([...ties.flatMap(([a, b]) => [a, b]), ...own.keys()])]
  return webOf(ids, (nation) => ({ nation, own: own.get(nation) ?? 0 }), ties)
}

const FEW_OUTSIDE = 20
export type PlayerRow = { player: PlayerFile; from: boolean }

/** A nation's players and whoever from elsewhere is tied to two of them or more (to one, where that makes few enough to read); never one of Azania's own, whose web is of themselves alone. */
export function playerWeb(report: Report, members: PlayerFile[], bond: Bond): Web<PlayerRow> & { pairs: Pair[]; least: number } {
  const inside = new Set(members.map((player) => player.name))
  const pairs = pairsOf(report.players.filter((player) => inside.has(player.name) || !player.ours), bond).filter(({ a, b }) => (members[0]?.ours ? inside.has(a.name) && inside.has(b.name) : inside.has(a.name) || inside.has(b.name)))
  const met = new Map<string, number>()
  for (const { a, b } of pairs) if (inside.has(a.name) !== inside.has(b.name)) for (const one of [a, b]) if (!inside.has(one.name)) met.set(one.name, (met.get(one.name) ?? 0) + 1)
  const least = bond !== 'online' && met.size <= FEW_OUTSIDE ? 1 : 2
  const kept = pairs.filter(({ a, b }) => [a, b].every((one) => inside.has(one.name) || met.get(one.name)! >= least))
  const people = new Map(kept.flatMap(({ a, b }) => [a, b]).map((player) => [player.name, player]))
  const web = webOf([...people.keys()], (name) => ({ player: people.get(name)!, from: !inside.has(name) }), kept.map(({ a, b, weight }) => [a.name, b.name, weight]))
  return { ...web, pairs: kept, least }
}

/** What an hour of the week rests on. */
export const weekBasis = (report: Report) => {
  const [each, weeks] = [Math.round(report.online.readings / WEEK), Math.max(1, Math.round(report.online.days / 7))]
  return `each hour from about ${count(each, 'reading')} over ${count(weeks, 'week')}`
}
