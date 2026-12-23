import { nationKey } from '../maps/abroad'
import { sideGuessed } from '../maps/alliances'
import { RULES } from '../maps/battle'
import type { Fighter } from '../maps/fights'
import type { Point } from '../maps/geo'
import type { WorldTown } from '../maps/world'

/**
 * Who keeps whose company, where people gather and how they get about, from
 * GovSec's readings of the map (src/govsec/record.ts), five to fifteen
 * minutes apart and no finer than a chunk, and from the battle tracker's
 * records (src/maps/fights.ts).
 *
 * Near isn't together, and together isn't friendly. So:
 *
 * - Near is NEAR blocks at one reading. On the map itself, those about
 *   something together stand within some 35 blocks, and mere neighbours
 *   from 100 to 300 apart.
 * - It counts for nothing where it's to be expected: at spawn and the
 *   trading outposts, in a crowd, and between two residents in their town.
 * - Two left standing in one spot all night are one meeting, not a hundred
 *   readings. What tells is meeting again, in other places, and most of all
 *   moving on together.
 * - A siege's battle is never company: the tracker knows who fought on
 *   which side. Elsewhere, two whose nations besiege one another (or who
 *   have fought each other) and meet are taken to have fought if either was
 *   hurt, to be at peace if they stayed a good while and nobody was, and
 *   else it's left open.
 * - Sharing a side isn't being friends. Two nations are on one side when
 *   one of them came to the other's siege and fought for it, as its play
 *   showed (ALLIES), not when both came to help a third: a nation's friends
 *   may be each other's enemies. A siege of one by the other is between
 *   them whoever came, and what they did side by side before it is over.
 *
 * Pure.
 */

export const NEAR = 48
/** More than this many about one spot is a crowd: being near says nothing there. */
const CROWD = 8
/** Readings further apart than this belong to different meetings, and say nothing of the way between. */
const APART_MS = 45 * 60_000
/** Gone this far between two readings, both of them and still near: they moved on together. */
const MOVED = 96
/** Hurt: below this share of full health. */
const HURT = 0.7
/** Enemies who stay near this many readings, nobody hurt, aren't fighting. */
const PEACE_READINGS = 3
/** A gathering is this many. */
const GATHERED = 3
/** Gatherings in open country are told apart by squares this wide. */
const GROUND = 128
/** On its way faster than this (blocks a second; a horse gallops at some 14), it was a teleport or a flight. */
const JUMP = 16
/** Two nations are told to fight on one side, or against each other at others' sieges, from this many battles and by this many different players: less is a stray, a hireling or chance. A siege between the two needs neither. */
const ALLIES = { battles: 3, players: 2 }
const SESSION_MS = RULES.sessionMinutes * 60_000

export type Here = { id: string; at: Point; town: WorldTown | null; health?: number }
export type Reading = { ms: number; day: string; here: Here[] }

/** A siege's battle, as the tracker recorded it: who fought on which side, and when they were in the siege zone (ms). */
export type Fight = {
  start: number
  town: string | null
  at: Point
  attacker: string
  defender: string
  /**
   * `nation`: the one they were of at the time, null for none, undefined for
   * not known. `guessed`: their side is a guess (src/maps/alliances.ts →
   * sideGuessed), so they were in the battle, and it says nothing of whom
   * they fought for. `by`, for one who doesn't live with their side: what
   * showed it. A death does only when the banner has shown the two nations
   * on one side (settled).
   */
  fighters: { name: string; side: 'attackers' | 'defenders'; from: number; to: number; nation?: string | null; by?: 'banner' | 'kill'; guessed?: true }[]
}

/** A battle's row (src/collections/maps/Battles.ts) as a Fight; null for one that says too little. */
export function fightOf(row: { startedAt: string; town?: string | null; attacker?: string | null; defender?: string | null; banner?: unknown; fighters?: unknown }): Fight | null {
  const start = Date.parse(row.startedAt)
  const banner = row.banner as Point | null | undefined
  if (Number.isNaN(start) || !Array.isArray(banner) || !Array.isArray(row.fighters)) return null
  return {
    start,
    town: row.town ?? null,
    at: [banner[0], banner[1]],
    attacker: row.attacker ?? '',
    defender: row.defender ?? '',
    fighters: (row.fighters as Fighter[]).flatMap((one, _, all) => {
      const { name, side, zone, first, last, nation } = one
      if (side === 'other' || zone < 60 || first === null || last === null) return []
      const by = one.by === 'banner' || one.by === 'kill' ? one.by : null
      return [{ name, side, from: start + first * 1000, to: start + last * 1000, ...(nation !== undefined && { nation }), ...(by && { by }), ...(sideGuessed(one, all) && { guessed: true as const }) }]
    }),
  }
}

/** What there is between two players. */
export type Tie = {
  /** Readings near one another outside any siege, on how many days, in how many meetings and places, and how often they moved on together from one reading to the next. */
  readings: number
  days: number
  meetings: number
  places: number
  moved: number
  /** Of the meetings, those of enemies: with one of them hurt, and without anything to tell. */
  clashes: number
  unclear: number
  /** Battles fought in at the same time, on one side and on opposite ones, for whom the battle shows it; never opposite for two of one nation at the time, whose sides were then told wrong. */
  beside: number
  against: number
}

export type Gathering = {
  battle: boolean
  town: WorldTown | null
  at: Point
  readings: number
  days: number
  /** The most there at once. */
  most: number
  last: number
  hours: number[]
  /** Readings that had enemies in it and somebody hurt. */
  clashes: number
  /** Everyone who was in it, by how many of its readings they were. */
  who: [string, number][]
}

const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const pairOf = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`)
const lower = (name: string) => name.toLowerCase()

/** Which fight, if any, someone standing at `at` was in the thick of. */
function fightFinder(fights: Fight[]) {
  const byHour = new Map<number, Fight[]>()
  for (const fight of fights) {
    const hour = Math.floor(fight.start / SESSION_MS)
    for (const each of [hour, hour + 1]) byHour.set(each, [...(byHour.get(each) ?? []), fight])
  }
  return (ms: number, at: Point): Fight | null =>
    (byHour.get(Math.floor(ms / SESSION_MS)) ?? []).find((fight) => ms >= fight.start && ms < fight.start + SESSION_MS && apart(at, fight.at) <= RULES.siegeZoneRadius + 16) ?? null
}

/** Whether two were on opposite sides of the sieges on record: their nations, or they themselves and never on one side. */
function enemies(fights: Fight[], nationOf: (id: string) => string | null, ties: Map<string, Tie>) {
  const atOdds = new Set(fights.map((fight) => pairOf(nationKey(fight.attacker), nationKey(fight.defender))))
  return (a: string, b: string): boolean => {
    const tie = ties.get(pairOf(a, b))
    if (tie && tie.beside > tie.against) return false
    if (tie && tie.against) return true
    const [one, other] = [nationOf(a), nationOf(b)]
    return Boolean(one && other && nationKey(one) !== nationKey(other) && atOdds.has(pairOf(nationKey(one), nationKey(other))))
  }
}

/** Battles at one nation's sieges (or a town's of no nation), on its side and on the other. */
export type Sides = { name: string; for: number; against: number }
/** Battles in which one of two nations fought for the other at its siege, and in which they were on opposite sides (every battle of a siege between them), and when the last was (ms). */
export type NationTie = { beside: number; against: number; last: number }

export type Company = {
  /** By the two, in lower case and in order, a line each. */
  ties: Map<string, Tie>
  /** In how many battles each fought. */
  fought: Map<string, number>
  /** For and against whom each fought, by the nation's key. */
  sides: Map<string, Map<string, Sides>>
  /** Nations' ties in battle, by their two keys, in order, a line each. */
  nations: Map<string, NationTie>
  gatherings: (among: (id: string) => boolean) => Gathering[]
}

/**
 * The fights with every side told by a death alone made a guess, unless a
 * player of the one nation has taken the banner for the other: players fall
 * while points are scored for others, so rivals who meet in enough battles
 * would come to look like friends.
 */
function settled(fights: Fight[]): Fight[] {
  const shown = ({ attacker, defender }: Fight, { side, nation }: Fight['fighters'][number]): string | null =>
    nation ? pairOf(nationKey(nation), nationKey(side === 'attackers' ? attacker : defender)) : null
  const proven = new Set(fights.flatMap((fight) => fight.fighters.filter((one) => one.by === 'banner').map((one) => shown(fight, one))))
  proven.delete(null)
  return fights.map((fight) =>
    fight.fighters.some((one) => one.by === 'kill')
      ? { ...fight, fighters: fight.fighters.map((one) => (one.by === 'kill' && !proven.has(shown(fight, one)) ? { ...one, guessed: true as const } : one)) }
      : fight,
  )
}

/**
 * What there is between nations in battle. At each, the besieger and the
 * besieged are on their own sides, whoever turned up; any other nation is on
 * the side most of its fighters were shown on, by the nation each was of at
 * the time.
 */
function nationTies(fights: Fight[]): Map<string, NationTie> {
  /** `came`: those who showed a nation's side at a siege that wasn't its own; null at its own. */
  type Camp = { nation: string; side: 'attackers' | 'defenders'; came: string[] | null }
  type Battle = { start: number; as: 'siege' | 'beside' | 'against'; came: string[] }
  const pairs = new Map<string, Battle[]>()
  for (const { attacker, defender, fighters, start } of fights) {
    if (!fighters.length) continue
    const camps = [{ nation: nationKey(attacker), side: 'attackers', came: null }, { nation: nationKey(defender), side: 'defenders', came: null }].filter((one) => one.nation) as Camp[]
    const shown = fighters.flatMap(({ name, side, nation, guessed }) => (nation && !guessed ? [{ name: lower(name), side, nation: nationKey(nation) }] : []))
    for (const nation of new Set(shown.map((one) => one.nation))) {
      if (camps.some((one) => one.nation === nation)) continue
      const on = (side: Camp['side']) => shown.filter((one) => one.nation === nation && one.side === side).map((one) => one.name)
      const [attackers, defenders] = [on('attackers'), on('defenders')]
      if (attackers.length !== defenders.length) camps.push(attackers.length > defenders.length ? { nation, side: 'attackers', came: attackers } : { nation, side: 'defenders', came: defenders })
    }
    camps.forEach((one, i) => {
      for (const other of camps.slice(i + 1)) {
        // Two who both came to help a third are no friends for that.
        if (one.nation === other.nation || (one.side === other.side && one.came && other.came)) continue
        const pair = pairOf(one.nation, other.nation)
        const as = one.side === other.side ? 'beside' : one.came || other.came ? 'against' : 'siege'
        pairs.set(pair, [...(pairs.get(pair) ?? []), { start, as, came: [...(one.came ?? []), ...(other.came ?? [])] }])
      }
    })
  }
  const ties = new Map<string, NationTie>()
  for (const [pair, battles] of pairs) {
    const sieges = battles.filter((one) => one.as === 'siege')
    const besieged = Math.max(0, ...sieges.map((one) => one.start))
    const enough = (as: Battle['as'], since = 0) => {
      const some = battles.filter((one) => one.as === as && one.start > since)
      return some.length >= ALLIES.battles && new Set(some.flatMap((one) => one.came)).size >= ALLIES.players ? some : []
    }
    const [beside, against] = [enough('beside', besieged), [...sieges, ...enough('against')]]
    if (beside.length || against.length) ties.set(pair, { beside: beside.length, against: against.length, last: Math.max(...[...beside, ...against].map((one) => one.start)) })
  }
  return ties
}

export function companyOf({ readings, fights: told, nationOf, homeOf }: { readings: Reading[]; fights: Fight[]; nationOf: (id: string) => string | null; homeOf: (id: string) => WorldTown | null }): Company {
  const fights = settled(told)
  const ties = new Map<string, Tie>()
  const tieOf = (pair: string): Tie => {
    let tie = ties.get(pair)
    if (!tie) ties.set(pair, (tie = { readings: 0, days: 0, meetings: 0, places: 0, moved: 0, clashes: 0, unclear: 0, beside: 0, against: 0 }))
    return tie
  }

  const fought = new Map<string, number>()
  const sides = new Map<string, Map<string, Sides>>()
  const nationThen = ({ name, nation }: Fight['fighters'][number]) => (nation === undefined ? nationOf(lower(name)) : nation)
  for (const { attacker, defender, fighters } of fights)
    // Whom each fought for and against, by whose siege it was.
    for (const one of fighters) {
      const mine = sides.get(lower(one.name)) ?? new Map<string, Sides>()
      sides.set(lower(one.name), mine)
      if (one.guessed) continue
      for (const [name, theirs] of [[attacker, 'attackers'], [defender, 'defenders']] as const) {
        if (!name) continue
        const sum = mine.get(nationKey(name)) ?? { name, for: 0, against: 0 }
        sum[one.side === theirs ? 'for' : 'against']++
        mine.set(nationKey(name), sum)
      }
    }
  const nations = nationTies(fights)
  for (const { fighters } of fights)
    fighters.forEach((one, i) => {
      fought.set(lower(one.name), (fought.get(lower(one.name)) ?? 0) + 1)
      for (const other of fighters.slice(i + 1)) {
        if (one.guessed || other.guessed) continue
        if (Math.min(one.to, other.to) - Math.max(one.from, other.from) < 60_000) continue
        const [mine, theirs] = [nationThen(one), nationThen(other)]
        if (one.side !== other.side && mine && theirs && nationKey(mine) === nationKey(theirs)) continue
        tieOf(pairOf(lower(one.name), lower(other.name)))[one.side === other.side ? 'beside' : 'against']++
      }
    })
  const hostile = enemies(fights, nationOf, ties)
  const fightAt = fightFinder(fights)
  const hurt = (one: Here) => one.health !== undefined && one.health < HURT

  // Everyone who isn't merely passing through, with the battle they're in.
  const placed = readings.map(({ ms, day, here }) => ({
    ms,
    day,
    here: here.filter((one) => !one.town || one.town.kind === 'town').map((one) => ({ ...one, fight: fightAt(ms, one.at) })),
  }))

  type Near = { ms: number; day: string; at: [Point, Point]; where: string; hurt: boolean }
  const met = new Map<string, Near[]>()
  const squareOf = (at: Point) => `${Math.floor(at[0] / GROUND)},${Math.floor(at[1] / GROUND)}`
  for (const { ms, day, here } of placed) {
    const out = here.filter((one) => !one.fight)
    const about = out.map((one) => out.filter((other) => apart(one.at, other.at) <= NEAR).length)
    out.forEach((one, i) => {
      if (about[i] > CROWD) return
      out.slice(i + 1).forEach((other, j) => {
        if (about[i + 1 + j] > CROWD || apart(one.at, other.at) > NEAR) return
        const home = homeOf(one.id)
        if (home && home === one.town && home === homeOf(other.id)) return
        const pair = pairOf(one.id, other.id)
        const at: [Point, Point] = one.id < other.id ? [one.at, other.at] : [other.at, one.at]
        met.set(pair, [...(met.get(pair) ?? []), { ms, day, at, where: one.town ? (one.town.id ?? one.town.name) : squareOf(one.at), hurt: hurt(one) || hurt(other) }])
      })
    })
  }
  for (const [pair, list] of met) {
    const tie = tieOf(pair)
    const [a, b] = pair.split('\n')
    tie.readings = list.length
    tie.days = new Set(list.map((one) => one.day)).size
    tie.places = new Set(list.map((one) => one.where)).size
    let meeting: Near[] = []
    const close = () => {
      if (!meeting.length) return
      tie.meetings++
      if (!hostile(a, b)) return
      if (meeting.some((one) => one.hurt)) tie.clashes++
      else if (meeting.length < PEACE_READINGS) tie.unclear++
    }
    for (const one of list) {
      const before = meeting.at(-1)
      if (before && one.ms - before.ms > APART_MS) {
        close()
        meeting = []
      } else if (before && apart(before.at[0], one.at[0]) >= MOVED && apart(before.at[1], one.at[1]) >= MOVED) tie.moved++
      meeting.push(one)
    }
    close()
  }

  /**
   * Where three or more stood together, counting only `among`, so that who
   * is left out shows in nothing: a battle apart from anything else at the
   * same place.
   */
  const gatherings = (among: (id: string) => boolean): Gathering[] => {
    type Sum = Gathering & { spots: Map<string, { at: Point; count: number }>; on: Set<string>; people: Map<string, number> }
    const all = new Map<string, Sum>()
    for (const { ms, day, here } of placed) {
      const left = here.filter((one) => among(one.id))
      const counted = new Set<string>()
      while (left.length) {
        const group = [left.pop()!]
        for (let i = 0; i < group.length; i++)
          for (let j = left.length - 1; j >= 0; j--) if (apart(group[i].at, left[j].at) <= NEAR) group.push(...left.splice(j, 1))
        if (group.length < GATHERED) continue
        const middle = group.reduce((best, one) => (sumApart(one, group) < sumApart(best, group) ? one : best))
        // A siege's battles are one place, its banner's, however far about it they range.
        const id = middle.fight ? `battle|${middle.fight.at.join()}` : middle.town ? `town|${middle.town.id ?? middle.town.name}` : squareOf(middle.at)
        let sum = all.get(id)
        if (!sum)
          all.set(
            id,
            (sum = { battle: Boolean(middle.fight), town: middle.town, at: middle.fight?.at ?? middle.at, readings: 0, days: 0, most: 0, last: 0, hours: new Array<number>(24).fill(0), clashes: 0, who: [], spots: new Map(), on: new Set(), people: new Map() }),
          )
        const spot = sum.spots.get(middle.at.join()) ?? { at: middle.at, count: 0 }
        spot.count++
        sum.spots.set(middle.at.join(), spot)
        sum.most = Math.max(sum.most, group.length)
        for (const one of group) sum.people.set(one.id, (sum.people.get(one.id) ?? 0) + 1)
        // Two groups about one place at one reading are one reading of it.
        if (counted.has(id)) continue
        counted.add(id)
        sum.readings++
        sum.on.add(day)
        sum.last = ms
        sum.hours[Math.floor(ms / 3_600_000) % 24]++
        if (!middle.fight && group.some(hurt) && group.some((one, i) => group.slice(i + 1).some((other) => hostile(one.id, other.id)))) sum.clashes++
      }
    }
    return [...all.values()].map(({ spots, on, people, ...sum }) => ({
      ...sum,
      at: sum.battle ? sum.at : [...spots.values()].sort((a, b) => b.count - a.count)[0].at,
      days: on.size,
      who: [...people].sort((a, b) => b[1] - a[1]),
    }))
  }

  return { ties, fought, sides, nations, gatherings }
}
const sumApart = (one: Here, group: Here[]) => group.reduce((sum, other) => sum + apart(one.at, other.at), 0)

/** A place on someone's way: where, from when to when they were seen there (ms). */
export type Stop = { at: Point; from: number; to: number }
/** How they came to a stop: seen at both ends in time to be sure they went; too fast for anything but a teleport or a flight; or not known, for want of a reading between. */
export type Leg = 'way' | 'jump' | 'gap'
export const legOf = (a: Stop, b: Stop): Leg => {
  const took = b.from - a.to
  return took > APART_MS ? 'gap' : apart(a.at, b.at) / (took / 1000) > JUMP ? 'jump' : 'way'
}

/** Someone's sightings, in order, as the places they were at: shuffling about a spot is staying there. */
export function stopsOf(sightings: { ms: number; at: Point }[]): Stop[] {
  const stops: Stop[] = []
  for (const { ms, at } of sightings) {
    const last = stops.at(-1)
    if (last && ms - last.to <= APART_MS && apart(last.at, at) <= NEAR) last.to = ms
    else stops.push({ at, from: ms, to: ms })
  }
  return stops
}

/** Stops as the report holds them: numbers in fours, chunk x and z, the minutes since the one before was left (for the first, since 1970) and the minutes stayed. */
export type Trail = number[]
export const packTrail = (stops: Stop[]): Trail => {
  let before = 0
  return stops.flatMap(({ at, from, to }) => {
    const [start, end] = [Math.round(from / 60_000), Math.round(to / 60_000)]
    const packed = [Math.floor(at[0] / 16), Math.floor(at[1] / 16), start - before, end - start]
    before = end
    return packed
  })
}
export function unpackTrail(trail: Trail): Stop[] {
  const stops: Stop[] = []
  for (let i = 0; i + 3 < trail.length; i += 4) {
    const from = (stops.at(-1)?.to ?? 0) + trail[i + 2] * 60_000
    stops.push({ at: [trail[i] * 16 + 8, trail[i + 1] * 16 + 8], from, to: from + trail[i + 3] * 60_000 })
  }
  return stops
}

/** The trips among stops: from one place stayed at (seen there twice or more) to the next, with no gap on the way. */
export function tripsOf(stops: Stop[]): { from: Stop; to: Stop; jump: boolean }[] {
  const trips: { from: Stop; to: Stop; jump: boolean }[] = []
  let from: Stop | null = null
  let jump = false
  stops.forEach((stop, i) => {
    const leg = i ? legOf(stops[i - 1], stop) : 'gap'
    if (leg === 'gap') from = null
    if (leg === 'jump') jump = true
    if (stop.to === stop.from) return
    if (from && apart(from.at, stop.at) >= 200) trips.push({ from, to: stop, jump })
    from = stop
    jump = false
  })
  return trips
}
