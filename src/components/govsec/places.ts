import type { Leg, Stop } from '@/govsec/company'
import type { GatheringPlace, PlayerFile, Report, Route, TieKind } from '@/govsec/report'
import { spoken } from '@/maps/data'
import type { Bounds, Point } from '@/maps/geo'

import { count, HOME, homeOf, listed, same, timeWords } from './words'

/**
 * GovSec's places in words: where a spot is, what a gathering looked like,
 * how someone came from one spot to the next. Pure. A spot is only as fine
 * as a chunk, and is named by the towns the report itself has on the map.
 */

/** A town, or the open country near one. */
export const placeWords = ({ town, near }: { town: string | null; near: string | null }) => (town ? spoken(town) : near ? `open country near ${spoken(near)}` : 'open country')

export const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const inBlocks = (blocks: number) => `${(blocks < 1000 ? Math.max(20, Math.round(blocks / 20) * 20) : Math.round(blocks / 100) * 100).toLocaleString('en-GB')} blocks`

export type Landmark = { name: string; at: Point }
const known = new WeakMap<Report, Landmark[]>()
/** The towns the report has somebody at, and where: enough to find one's way on a sketch without asking the map for it. */
export function landmarksOf(report: Report): Landmark[] {
  const had = known.get(report)
  if (had) return had
  const best = new Map<string, { at: Point; readings: number }>()
  const add = (town: string | null, at: Point, readings: number) => {
    if (town && readings > (best.get(town)?.readings ?? 0)) best.set(town, { at, readings })
  }
  for (const player of report.players) for (const place of player.places) add(place.town, place.at, place.readings)
  for (const place of report.gatherings ?? []) add(place.town, place.at, place.readings)
  for (const { routes = [] } of [...report.players, ...report.nations]) for (const route of routes) for (const end of [route.from, route.to]) add(end.town, end.at, 1)
  const all = [...best].map(([name, { at }]) => ({ name, at }))
  known.set(report, all)
  return all
}

/** "near Karsk", "some 1,200 blocks from Karsk", or nothing where no town is known about. */
export function nearWords(report: Report, at: Point): string | null {
  const nearest = landmarksOf(report).reduce<Landmark | null>((best, one) => (best && apart(best.at, at) <= apart(one.at, at) ? best : one), null)
  const far = nearest ? apart(nearest.at, at) : Infinity
  return !nearest || far > 6000 ? null : far <= 250 ? `near ${spoken(nearest.name)}` : `some ${inBlocks(far)} from ${spoken(nearest.name)}`
}

export function tookWords(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  return minutes < 90 ? count(minutes, 'minute') : minutes < 36 * 60 ? count(Math.round(minutes / 60), 'hour') : count(Math.round(minutes / 1440), 'day')
}

export const stayWords = ({ from, to }: Stop) => (to > from ? `${timeWords(from)} to ${timeWords(to)}` : timeWords(from))

/** How they came to a stop from the one before, as far as the readings say. */
export function legWords(leg: Leg, before: Stop, stop: Stop): string {
  const [took, blocks] = [tookWords(stop.from - before.to), inBlocks(apart(before.at, stop.at))]
  if (leg === 'gap') return `Not seen for ${took} before that, so how they came isn’t known.`
  return leg === 'jump' ? `${blocks} within ${took}: a teleport or a flight.` : `${blocks} from the last place, within ${took}.`
}

/* Gatherings. */

export type Mood = GatheringPlace['mood']
export const MOODS: Record<Mood, { label: string; words: string }> = {
  battle: { label: 'Battle', words: 'A siege’s battle, from the battle record.' },
  clash: { label: 'Likely a fight', words: 'Enemies were there and somebody was hurt, in most of its readings. An inference, not a record.' },
  calm: { label: 'Calm', words: 'No fight that anyone could tell.' },
}
export const gatheringKey = ({ of, at, mood }: GatheringPlace) => `${of ?? ''}|${at.join()}|${mood}`

/**
 * Those of a nation (`HOME` for Azania's own), or of everybody; a place where
 * only Azania's own were seen is on their page and no other. Someone cleared
 * for some nations has no gatherings of everybody: theirs are those nations'.
 */
export function gatheringsOf(report: Report, nation: string | null): GatheringPlace[] {
  const all = [...(report.gatherings ?? [])].sort((a, b) => b.readings - a.readings || b.most - a.most)
  if (nation === null) {
    const everybody = all.filter((one) => one.of === null && !(one.who.length && one.who.every((who) => who.ours)))
    return everybody.length ? everybody : all.filter((one) => one.of !== null && !one.ours)
  }
  const of = nation === HOME ? homeOf(report)?.name : nation
  return of ? all.filter((one) => same(one.of, of)) : []
}

/** Whether the report was made since these were told at all: one from before says nothing of them, not even that there's nothing. */
export const tellsWays = (report: Report) => report.gatherings !== undefined

/* Routes. */

export type NationRoute = Route & { players: number; nation: string; ours: boolean }
export const routeKey = ({ from, to, nation }: Pick<Route, 'from' | 'to'> & { nation?: string }) => `${nation ?? ''}|${from.at.join()}|${to.at.join()}`

/** The routes of a nation, or the busiest of every nation abroad. */
export function routesOf(report: Report, nation: string | null): NationRoute[] {
  return report.nations
    .filter((one) => (nation === HOME ? one.ours : nation ? same(one.name, nation) : !one.ours))
    .flatMap((one) => (one.routes ?? []).map((route) => ({ ...route, nation: one.name, ours: Boolean(one.ours) })))
    .sort((a, b) => b.trips - a.trips)
    .slice(0, nation ? undefined : 40)
}

const sameEnd = (a: Route['from'], b: Route['from']) => (a.town || b.town ? same(a.town, b.town) : apart(a.at, b.at) < 400)
/** Players of a nation known to make a trip often themselves: some of those who make it. */
export const travellersOf = (report: Report, route: NationRoute): PlayerFile[] =>
  report.players.filter(
    (player) => same(player.nation, route.nation) && player.routes?.some((one) => (sameEnd(one.from, route.from) && sameEnd(one.to, route.to)) || (sameEnd(one.from, route.to) && sameEnd(one.to, route.from))),
  )

/** Points all in view, with a little of the country round them. */
export function around(points: Point[], more = 300): Bounds | null {
  if (!points.length) return null
  const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)]
  return { minX: Math.min(...xs) - more, maxX: Math.max(...xs) + more, minZ: Math.min(...zs) - more, maxZ: Math.max(...zs) + more }
}

/* Who has to do with whom. */

type Tie = PlayerFile['with'][number]
/** One from before ties were told apart was company by the measure of the time. */
export const kindOf = (tie: Tie): TieKind => tie.as ?? 'company'

/** Two of one nation now who once fought each other: when that was. */
const formerly = (tie: Tie) => (tie.formerly && tie.nation ? `, before both were of ${spoken(tie.nation)}` : '')
const sides = (tie: Tie, but: string) => {
  const { beside = 0, against = 0 } = tie
  const said = [beside ? `side by side in ${count(beside, 'battle')}` : null, against ? `against each other in ${beside ? against : count(against, 'battle')}${formerly(tie)}` : null].filter((one) => one !== null)
  return said.length ? `${but} fought ${listed(said)}` : null
}

/** What it rests on, in a sentence or two. */
export function tieWords(tie: Tie): string {
  const { meetings, moved = 0, places = 0, clashes = 0, unclear = 0, beside = 0, against = 0 } = tie
  if (meetings === undefined) return `Near each other in ${count(tie.readings, 'reading')}.`
  const kind = kindOf(tie)
  const met = `${count(meetings, 'meeting')}${places > 1 ? `, ${count(places, 'place')}` : ''}`
  if (kind === 'company') {
    const more = [moved ? `moved on together ${moved === 1 ? 'once' : moved === 2 ? 'twice' : `${moved} times`}` : null, clashes ? `one of them was hurt in ${clashes}` : null].filter((one) => one !== null)
    const fought = sides(tie, tie.against && tie.against > (tie.beside ?? 0) ? 'Yet they' : 'They also')
    return `${met}${more.length ? `; ${listed(more)}` : ''}.${fought ? ` ${fought}.` : ''}`
  }
  if (kind === 'unclear') {
    const told = [clashes ? `somebody was hurt in ${clashes}, likely a fight` : null, unclear ? `nothing to tell by in ${unclear}` : null].filter((one) => one !== null)
    const fought = sides(tie, 'They')
    return `${met}${told.length ? `: ${listed(told)}` : ''}.${fought ? ` ${fought}.` : ''}`
  }
  const [mine, other] = kind === 'beside' ? [beside, against] : [against, beside]
  return `${count(mine, 'battle')}${kind === 'against' ? formerly(tie) : ''}${other ? `; ${kind === 'beside' ? 'against each other' : 'side by side'} in ${other}${kind === 'beside' ? formerly(tie) : ''}` : ''}.${meetings ? ` Near each other outside battles, too: ${met}.` : ''}`
}
