import { serverClock, sessionClock } from '@/maps/battle'
import { spoken } from '@/maps/data'
import type { NationFile, PlayerFile, Report, Sure, TownFile } from '@/govsec/report'

/**
 * GovSec's figures in words, and what its pages and its layer on the map
 * look up in the report. Pure. Nothing here says more than the readings
 * do. When comes from who was online, where from who was seen on the map,
 * and the two are never swapped: the map hides some who are online, so
 * nobody is "away" for not being on it. An hour with no reading is left out
 * of every sentence, not counted as a quiet one.
 */

const HOUR = 3_600_000
const DAY = 86_400_000

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`
export const hourWords = (hour: number) => `${String(((hour % 24) + 24) % 24).padStart(2, '0')}:00`
/** "12:00 to 15:00": the hours from the start of `from` to the end of `to`. */
export const spanWords = ([from, to]: [number, number]) => ((to + 1 - from + 24) % 24 === 0 ? 'all day' : `${hourWords(from)} to ${hourWords(to + 1)}`)
/** "a, b and c". */
export const listed = (words: string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

export function agoWords(at: number, now: number): string {
  const ago = Math.max(0, now - at)
  if (ago < 2 * 60_000) return 'just now'
  if (ago < 1.5 * HOUR) return `${Math.round(ago / 60_000)} minutes ago`
  if (ago < 36 * HOUR) return `${count(Math.round(ago / HOUR), 'hour')} ago`
  return `${count(Math.round(ago / DAY), 'day')} ago`
}

/** "43 minutes", "5 h 10 min". */
export function inWords(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  if (minutes < 60) return count(minutes, 'minute')
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
}

const UTC_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' })
const UTC_TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })
export const dayWords = (at: number) => UTC_DAY.format(at)
export const timeWords = (at: number) => UTC_TIME.format(at)

/** The battle session on now or next, and the hour it starts, by the server's clock and in UTC. */
export function sessionNow(now: number) {
  const { on, start, end } = sessionClock(now)
  return { on, start, end, hour: serverClock(start).hour, utc: new Date(start).getUTCHours() }
}

/** An hour of the day in UTC by the server's clock, as it is today: it moves with the server's summer time. */
export const serverHour = (utc: number, now: number) => serverClock(Math.floor(now / DAY) * DAY + utc * HOUR).hour

/** Fewer days of positions than this, and where anyone is found is a first impression: the record of the map is younger than that of who's online. */
export const YOUNG_DAYS = 4

/** The nation a director has open on the map when it's Azania's own: whoever is of it, by the report's own mark, whatever the nation is called. */
export const HOME = '*home'

/** The players of a nation, or of Azania, or everyone from abroad: Azania's own are never among the others. */
export const playersOf = (report: Report, nation: string | null): PlayerFile[] =>
  report.players.filter((player) => (nation === HOME ? player.ours : nation ? same(player.nation, nation) : !player.ours))
export const homeOf = (report: Report): NationFile | null => report.nations.find((nation) => nation.ours) ?? null
/** Whether the report has Azania's own in it: only a director's does (src/access/govsec.ts). */
export const hasHome = (report: Report) => Boolean(homeOf(report)) || report.players.some((player) => player.ours) || report.towns.some((town) => town.ours)

/** How sure, in the words the marks carry. */
export const SURE_WORDS: Record<Sure, string> = { low: 'Little to go on', fair: 'Fair evidence', good: 'Good evidence' }

/**
 * The stretch of the day around the hour with the most, as far as it stays
 * above half of it; and the longest stretch with next to nobody (a tenth
 * of the most, or less). Hours nobody read end a stretch. Null when nobody
 * was on at any hour, or no stretch of two hours is quiet.
 */
export function peakOf(hours: (number | null)[]): [number, number] | null {
  const top = Math.max(0, ...hours.map((value) => value ?? 0))
  if (!top) return null
  const at = hours.indexOf(top)
  const high = (hour: number) => (hours[(hour + 24) % 24] ?? 0) >= top / 2
  let [from, to] = [at, at]
  while (to - from < 23 && high(from - 1)) from--
  while (to - from < 23 && high(to + 1)) to++
  return [(from + 24) % 24, to % 24]
}

export function quietOf(hours: (number | null)[]): [number, number] | null {
  const top = Math.max(0, ...hours.map((value) => value ?? 0))
  if (!top) return null
  let best: { from: number; length: number } | null = null
  for (let from = 0; from < 24; from++) {
    let length = 0
    while (length < 24) {
      const value = hours[(from + length) % 24]
      if (value === null || value > top / 10) break
      length++
    }
    if (length >= 2 && length > (best?.length ?? 0)) best = { from, length }
  }
  return best && [best.from, (best.from + best.length - 1) % 24]
}

/** What a file is of. */
export type Subject = { kind: 'player' | 'town' | 'nation'; name: string }

/** A subject as the part of an address after the #, which no server is sent: "player/Name". */
export const hashOf = ({ kind, name }: Subject) => `${kind}/${encodeURIComponent(name)}`
export function subjectOf(hash: string): Subject | null {
  const match = /^#?(player|town|nation)\/([^/]+)$/.exec(hash)
  if (!match) return null
  try {
    return { kind: match[1] as Subject['kind'], name: decodeURIComponent(match[2]) }
  } catch {
    return null
  }
}

/** Names compared as Towny and the game do: whatever the case, a space or an underscore. */
export const same = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b) && spoken(a!).toLowerCase() === spoken(b!).toLowerCase()

export const playerIn = (report: Report, name: string): PlayerFile | null => report.players.find((one) => same(one.name, name)) ?? null
export const townIn = (report: Report, name: string): TownFile | null => report.towns.find((one) => same(one.name, name)) ?? null
export const nationIn = (report: Report, name: string): NationFile | null => report.nations.find((one) => same(one.name, name)) ?? null

/** Whether there's a file of something: a town gone from the map has none, nor has whatever is outside the reader's clearance. */
export const fileOf = (report: Report, { kind, name }: Subject) => (kind === 'player' ? playerIn(report, name) : kind === 'town' ? townIn(report, name) : nationIn(report, name))

/** Whether a finding is about a player, a town or a nation. */
export function isAbout(finding: Report['findings'][number], { kind, name }: Subject): boolean {
  if (kind === 'nation') return same(finding.nation, name) || (finding.kind === 'moved' && (same(finding.from, name) || same(finding.to, name)))
  if (kind === 'town') return finding.kind === 'gathering' ? same(finding.near, name) : 'town' in finding && finding.kind !== 'quiet' && same(finding.town, name)
  return finding.kind === 'gathering' ? finding.players.some((player) => same(player, name)) : 'player' in finding && same(finding.player, name)
}

export type Hit = Subject & { line: string; ours: boolean }

const plain = (text: string) => spoken(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')

/** Files by name, those that start with what's typed first; with nothing typed, the players from abroad last online. */
export function search(report: Report, query: string, limit = 9): Hit[] {
  const needle = plain(query.trim())
  const players = report.players.map((one): Hit => ({ kind: 'player', name: one.name, ours: Boolean(one.ours), line: one.town ? `${spoken(one.town)}${one.nation ? `, ${spoken(one.nation)}` : ''}` : 'Of no town' }))
  if (!needle) return players.filter((one) => !one.ours).slice(0, 6)
  const all: Hit[] = [
    ...players,
    ...report.nations.map((one): Hit => ({ kind: 'nation', name: one.name, ours: Boolean(one.ours), line: `Nation, ${count(one.towns, 'town')}` })),
    ...report.towns.map((one): Hit => ({ kind: 'town', name: one.name, ours: Boolean(one.ours), line: one.nation ? `Town, ${spoken(one.nation)}` : 'Town of no nation' })),
  ]
  // A Bedrock player's dot needn't be typed.
  const rank = (name: string) => (plain(name).replace(/^\./, '').startsWith(needle.replace(/^\./, '')) ? 0 : plain(name).includes(needle) ? 1 : 2)
  return all
    .map((hit) => ({ hit, rank: rank(hit.name) }))
    .filter((one) => one.rank < 2)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((one) => one.hit)
}
