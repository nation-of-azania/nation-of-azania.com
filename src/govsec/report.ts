import type { Clearance } from '../access/govsec'
import { homeNationOf, nationKey, relationWith, sameNation } from '../maps/abroad'
import { RULES, serverClock, sessionClock } from '../maps/battle'
import type { Relation } from '../maps/data'
import { inOutlines, type Point } from '../maps/geo'
import type { Stance } from '../maps/registry'
import { SLOT_MINUTES, SLOTS, bitsOf, dayOf, hasSlot } from '../maps/slots'
import type { World, WorldTown } from '../maps/world'
import { companyOf, packTrail, stopsOf, tripsOf, type Fight, type Reading, type Tie, type Trail } from './company'
import { middleOf, slotsRead, unpackSightings, type DaySightings } from './record'

/**
 * What Azeegle GovSec makes of two records. Where players usually are, who
 * they're seen with and who visits a town come from its own, of positions
 * (src/govsec/record.ts). When they're on, how many of a nation are on in
 * each battle session, and who has stopped turning up come from the one
 * Azeegle Maps keeps of who is online (src/lib/presence.ts), which is
 * longer, and has those the map hides. Who keeps whose company, where people
 * gather and how they get about: src/govsec/company.ts. Every finding carries how many
 * readings and days it rests on, and so how sure it is (sureOf). In-game
 * only: hours are the readings' own, in UTC, and nothing is inferred from
 * them about the person playing.
 *
 * Whatever is of Azania's own residents and towns is marked `ours`, and
 * `reportFor` leaves it out for anyone below a director's clearance
 * (src/access/govsec.ts). Pure; src/lib/govsec.ts runs it.
 */

/** Company counts from this many meetings and readings together, on two days at least, or from moving on together so often; a side in battle, from this many battles. */
const COMPANY = { meetings: 2, readings: 4, days: 2, moved: 3, battles: 3 }
/** Of company, of those fought beside and of those fought against, this many are told, from abroad and from Azania each. */
const TIES_TOLD = 5
/** Of the nations whose sieges someone fought at, this many are told. */
const WARS_TOLD = 8
/** A trail goes back this far, with this many stops at most. */
const TRAIL = { ms: 3 * 86_400_000, stops: 32, least: 3 }
/** A route is usual from this many trips on two days; a nation's, by two of its players at least. */
const ROUTE = { trips: 3, days: 2, told: 6, nation: 12 }
/** A place people gather at is told from two readings; so many for all, and for each nation. */
const GATHERINGS = { readings: 2, told: 50, nation: 10, who: 8 }
/** A gathering: this many of one nation, this near a town of Azania's, at one reading. */
const GATHERING = { players: 3, blocks: 400 }
/** Quiet: seen on this many days of the record, and not in the last `days`. */
const QUIET = { seenDays: 4, days: 7 }
const MAYOR_QUIET_DAYS = 14
/** Those who've gone are many, and old news by the next day: only the weightiest are told, after what changed; every file says it of its own. */
const GONE_TOLD = 8
const FINDINGS_TOLD = 60
/** Places in open country are told apart by squares this wide. */
const WILDS = 256
const DAY = 86_400_000

/** Someone's week and usual company at the keyboard are drawn from this many days online; less is only noise. */
const CHART_DAYS = 5
/** On together: at least this many readings on this many days, and this many times what their usual hours and days would give by chance. */
const PEERS = { readings: 36, days: 6, lift: 1.5, told: 6 }

export type Sure = 'low' | 'fair' | 'good'
/** How sure a finding is, by what it rests on. */
export const sureOf = (readings: number, days: number): Sure =>
  readings >= 60 && days >= 10 ? 'good' : readings >= 15 && days >= 4 ? 'fair' : 'low'

/** A town on a day: name, nation, ruler, residents, chunks, bank; by Towny's id (or its name). */
export type DayTowns = Record<string, [string, string | null, string | null, number, number, number | null]>

/** A day of who was online: for each name, a bit for each five-minute slot (src/lib/presence.ts). */
export type OnlineDay = { day: string; slots: Record<string, string> | null }

export type RecordedDay = {
  day: string
  read: string
  sightings: DaySightings | null
  /** How often each was seen, for a day whose positions were let go. */
  counts: Record<string, number> | null
}

/** A place someone is often seen: a town's claims, or open country near one. `at` is the middle of the chunk they're most in there; `hours`, how many of its readings fell in each hour of the day (UTC). */
export type Place = { town: string | null; near: string | null; at: Point; readings: number; share: number; hours: number[] }

/** What a figure rests on. */
export type Basis = { readings: number; days: number; sure: Sure }

/**
 * Figures for charts, one character each so that the report stays small:
 * `-` for nothing read, else 0–z for 0 to 35. A week is 168 of them, from
 * Monday 00:00 UTC by the hour; `daily` has one for each day of
 * `Report.charts.days`. `unchart` reads them.
 */
export type Charted = string
const TOP = 35
export const chart = (values: (number | null)[]): Charted =>
  values.map((value) => (value === null ? '-' : Math.max(value > 0 ? 1 : 0, Math.min(TOP, Math.round(value))).toString(36))).join('')
/** The figures of a chart, as they were put in: counts as they are, shares as 0–1 with `of` TOP_SHARE. */
export const unchart = (charted: Charted, of = 1): (number | null)[] => [...charted].map((char) => (char === '-' ? null : parseInt(char, 36) / of))
export const TOP_SHARE = TOP

/**
 * What someone is to a player: company they keep, someone they fight beside
 * or against at sieges, or someone of a nation at odds with theirs they've
 * been near, whether to fight or not being anyone's guess.
 */
export type TieKind = 'company' | 'beside' | 'against' | 'unclear'

/** A trip made often, either way: between two places (a town's name, or null in open country), and whether it's mostly too fast for a horse. */
export type Route = { from: End; to: End; trips: number; days: number; jump: boolean }
type End = { town: string | null; near: string | null; at: Point }

/** Azania's own, for a director's eyes. */
type Ours = { ours?: true }

export type PlayerFile = Ours & Basis & {
  name: string
  town: string | null
  nation: string | null
  mayor: boolean
  /** When last online, on the map or hidden from it. */
  seen: number
  /** Where and when last on the map; null for someone it hasn't shown. */
  last: { at: Point; ms: number } | null
  /** Where they usually are; `readings`, `days` and `sure` above are of these positions, 0 for someone the map hasn't shown. */
  places: Place[]
  /** For each hour of the day (UTC), the share of its readings they were online in, 0–1; null where none was made. What it rests on is `online`. */
  hours: (number | null)[]
  online: Basis
  /** Those they have to do with (`formerly`: fought against, before the two came to be of one nation): `readings` near one another on `days`; the rest (src/govsec/company.ts → Tie) and what it comes to are missing from a report made before they were told. */
  with: (Ours & { name: string; nation: string | null; readings: number; days: number; sure?: Sure; as?: TieKind; formerly?: true } & Partial<Omit<Tie, 'readings' | 'days'>>)[]
  /** Battles they fought in, and in how many at each nation's sieges they were on its side and on the other. */
  fought?: number
  wars?: (Ours & { nation: string; for: number; against: number })[]
  /** Where they've been these three days (src/govsec/company.ts → unpackTrail). */
  trail?: Trail
  routes?: Route[]
  /** The share (of TOP_SHARE) of the readings they were online in, by the hour of the week; for those with enough days. */
  week?: Charted
  /** The same day by day. */
  daily?: Charted
  /** How many of the battle sessions read, by their hour, they were online for at some time. */
  attended?: { hour: number; came: number; of: number }[]
  /** Those online at the same time far more often than both's hours and days would give by chance: `lift` times as often. Says nothing of where. */
  peers?: (Ours & { name: string; nation: string | null; readings: number; days: number; lift: number })[]
}

/** A battle session by the server's clock: how many of a nation (or a town without one) were online, on average and at most. */
export type SessionCount = Basis & { hour: number; average: number; most: number }

export type NationFile = Ours & {
  name: string
  stance: Stance | null
  towns: number
  residents: number
  /** How many of its players have a file. */
  seen: number
  sessions: SessionCount[]
  /** Its residents online by the hour (UTC), on average; null where nothing was read. */
  hours: (number | null)[]
  /** On average by the hour of the week, to a tenth. */
  week?: (number | null)[]
  /** How many different residents were online each day. */
  daily?: Charted
  /** The most online at once in each battle session, day by day (the UTC day it began on). */
  history?: { hour: number; most: Charted }[]
  /** The trips its players make most. */
  routes?: (Route & { players: number })[]
}

/**
 * A place three or more are often together at. `of` a nation counts its
 * players alone; without one everybody is counted, from abroad only, or,
 * marked `ours`, with Azania's.
 */
export type GatheringPlace = Ours & {
  of: string | null
  town: string | null
  near: string | null
  at: Point
  /** In a siege's battle; enemies there and somebody hurt, more often than not, outside one; or neither. */
  mood: 'battle' | 'clash' | 'calm'
  readings: number
  days: number
  sure: Sure
  most: number
  last: number
  /** How many of its readings fell in each hour (UTC). */
  hours: number[]
  /** How many different players, and those there most. */
  people: number
  who: (Ours & { name: string; nation: string | null; readings: number })[]
}

export type TownFile = Ours & {
  id: string
  name: string
  nation: string | null
  residents: number
  chunks: number
  bank: number | null
  ruler: string | null
  /** When its mayor was last online; null for not in the record. */
  rulerSeen: number | null
  /** For a town without a nation, its own; else its nation's say it. */
  sessions: SessionCount[] | null
  hours: (number | null)[]
  /** How many different residents were online each day. */
  daily?: Charted
  /** People from elsewhere seen in its claims. */
  visitors: (Ours & { name: string; nation: string | null; readings: number; days: number; last: number })[]
}

/**
 * What there is between two nations: battles in which one fought for the
 * other at its siege, and in which they were on opposite sides (each nation
 * of the time; src/govsec/company.ts → nationTies), when the last was, and
 * how many pairs of their players keep company.
 */
export type Between = Ours & { a: string; b: string; beside: number; against: number; last: number | null; company: number }

/** What a finding is of, by its kind; its nation, Azania's stance to it, and how much it weighs beside the others go with it. */
type Found =
  | { kind: 'gathering'; near: string; at: Point; players: string[]; first: number; last: number; readings: number }
  | { kind: 'founded'; town: string }
  | { kind: 'fallen'; town: string }
  | { kind: 'moved'; town: string; from: string | null; to: string | null }
  | { kind: 'residents' | 'chunks' | 'bank'; town: string; from: number; to: number; days: number }
  | { kind: 'mayor'; town: string; player: string; seen: number | null; days: number }
  | { kind: 'quiet'; player: string; town: string | null; seen: number; readings: number }

export type Finding = Ours & { nation: string | null; stance: Stance | null; weight: number } & Found

/** The shape of a saved report: one of another isn't read (src/lib/govsec.ts). */
export const REPORT_VERSION = 2

export type Report = {
  version: typeof REPORT_VERSION
  at: number
  /** The first day of the record of positions, how many days it has, and how many readings those rest on. */
  since: string | null
  days: number
  readings: number
  /** The same of the record of who was online. */
  online: { since: string | null; days: number; readings: number }
  /** What the charts' figures are counted along; missing from a report made before there were any, as are the figures themselves. */
  charts?: { days: string[] }
  gatherings?: GatheringPlace[]
  between?: Between[]
  findings: Finding[]
  players: PlayerFile[]
  towns: TownFile[]
  nations: NationFile[]
}

export const dayTownsOf = (world: World): DayTowns =>
  Object.fromEntries(
    world.towns.filter((town) => town.kind === 'town').map((town) => [town.id ?? town.name, [town.name, town.nation, town.ruler, town.residents, town.chunks, town.bank]]),
  )

/** How many bits of a word are set. */
const ones = (word: number): number => {
  word -= (word >>> 1) & 0x55555555
  word = (word & 0x33333333) + ((word >>> 2) & 0x33333333)
  return (((word + (word >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}
const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places
const key = (name: string) => name.toLowerCase()
const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Which town's claims a chunk lies in, each chunk looked up once. */
function townFinder(towns: WorldTown[]) {
  const claims = towns.flatMap((town) =>
    town.claims.map((claim) => ({ town, claim, minX: Math.min(...claim.x), maxX: Math.max(...claim.x), minZ: Math.min(...claim.z), maxZ: Math.max(...claim.z) })),
  )
  const known = new Map<string, WorldTown | null>()
  return (at: Point): WorldTown | null => {
    const id = at.join()
    let town = known.get(id)
    if (town === undefined) {
      const [x, z] = at
      town = claims.find((one) => x > one.minX && x < one.maxX && z > one.minZ && z < one.maxZ && inOutlines(at, [one.claim]))?.town ?? null
      known.set(id, town)
    }
    return town
  }
}

/** How sure it is that two have to do with each other: by the days, and by what chance doesn't explain. */
const sureOfTie = (as: TieKind, tie: Tie): Sure => {
  if (as === 'unclear') return 'low'
  if (as !== 'company') return tie[as] >= 10 ? 'good' : tie[as] >= 5 ? 'fair' : 'low'
  const telling = tie.moved + 2 * (tie.places - 1)
  return tie.days >= 8 && telling >= 6 ? 'good' : tie.days >= 3 && telling >= 2 ? 'fair' : 'low'
}

type Seen = { ms: number; day: string; at: Point; town: WorldTown | null }
type Resident = { name: string; town: WorldTown }

export function reportOf({
  now,
  days,
  online = [],
  fights = [],
  towns: census,
  world,
  ours,
  relations,
}: {
  now: number
  days: RecordedDay[]
  online?: OnlineDay[]
  /** The sieges' battles on record. */
  fights?: Fight[]
  /** The towns as they were, by day: at least yesterday's and a week ago's, where kept. */
  towns: { day: string; towns: DayTowns }[]
  world: World
  /** Azania's towns: Towny's ids and names. */
  ours: { townyId?: string | null; name: string }[]
  relations: Relation[]
}): Report {
  const ourIds = new Set(ours.map((town) => town.townyId).filter(Boolean))
  const ourNames = new Set(ours.map((town) => key(town.name)))
  const known = (town: WorldTown) => (town.id ? ourIds.has(town.id) : false) || ourNames.has(key(town.name))
  // Whatever is in Azania's nation is its own, so that a town just come to it isn't read about before the site has heard of it.
  const homeNation = homeNationOf(world.towns.filter(known))
  const isOurs = (town: WorldTown) => known(town) || sameNation(town.nation, homeNation)
  const stanceOf = (nation: string | null) => relationWith(nation, relations)?.stance ?? null
  const homes = new Map<string, Resident>()
  for (const town of world.towns) for (const name of town.people) homes.set(key(name), { name, town })
  const findTown = townFinder(world.towns)
  const homed = world.towns.filter((town) => town.home)
  const nearest = (at: Point): string | null => {
    let best: { name: string; blocks: number } | null = null
    for (const town of homed) {
      const blocks = apart(at, town.home!)
      if (!best || blocks < best.blocks) best = { name: town.name, blocks }
    }
    return best?.name ?? null
  }

  // The readings, one after another: when, and who was where.
  const seen = new Map<string, Seen[]>()
  const names = new Map<string, string>()
  const readings: Reading[] = []
  /** The last day someone was seen on, for days whose positions are gone. */
  const lastDay = new Map<string, number>()
  const recorded = [...days].sort((a, b) => a.day.localeCompare(b.day))
  for (const { day, read, sightings, counts } of recorded) {
    const start = Date.parse(`${day}T00:00:00Z`)
    if (!sightings) {
      for (const [name, count] of Object.entries(counts ?? {})) if (count) lastDay.set(key(name), start)
      continue
    }
    const slots = new Map(slotsRead(read).map((slot) => [slot, { ms: start + slot * SLOT_MINUTES * 60_000, day, here: [] as Reading['here'] }]))
    for (const [name, packed] of Object.entries(sightings)) {
      const id = key(name)
      names.set(id, name)
      const list = seen.get(id) ?? []
      for (const sighting of unpackSightings(packed)) {
        const reading = slots.get(sighting.slot)
        if (!reading) continue
        const at = middleOf(sighting)
        const town = findTown(at)
        list.push({ ms: reading.ms, day, at, town })
        reading.here.push({ id, at, town, ...(sighting.health !== undefined && { health: sighting.health }) })
      }
      seen.set(id, list)
    }
    readings.push(...slots.values())
  }
  for (const { fighters } of fights) for (const { name } of fighters) if (!names.has(key(name))) names.set(key(name), name)

  // Who was online at each reading: Maps' record, and whoever the positions have besides. A slot with anybody in it was
  // read; Maps' record doesn't say which found nobody.
  const onlineReadings = new Map<number, { ms: number; day: string; ids: Set<string> }>()
  const readingAt = (ms: number, day: string) => {
    let reading = onlineReadings.get(ms)
    if (!reading) onlineReadings.set(ms, (reading = { ms, day, ids: new Set() }))
    return reading
  }
  for (const { day, slots } of online) {
    const start = Date.parse(`${day}T00:00:00Z`)
    if (Number.isNaN(start)) continue
    for (const [name, packed] of Object.entries(slots ?? {})) {
      const id = key(name)
      if (!names.has(id)) names.set(id, name)
      const bits = bitsOf(packed)
      for (let slot = 0; slot < SLOTS; slot++) if (hasSlot(bits, slot)) readingAt(start + slot * SLOT_MINUTES * 60_000, day).ids.add(id)
    }
  }
  for (const { ms, day, here } of readings) {
    const { ids } = readingAt(ms, day)
    for (const one of here) ids.add(one.id)
  }
  const onlineInOrder = [...onlineReadings.values()].sort((a, b) => a.ms - b.ms)

  const hourOf = (ms: number) => Math.floor(ms / 3_600_000) % 24
  const readAt = new Array<number>(24).fill(0)
  /** When each was online: by the hour, on how many readings and days, and last. */
  const on = new Map<string, { hours: number[]; week: number[]; daily: number[]; bits: Uint32Array; readings: number; days: Set<string>; last: number }>()
  const chartDays = [...new Set(onlineInOrder.map((reading) => reading.day))]
  const dayIndex = new Map(chartDays.map((day, index) => [day, index]))
  const zeros = (length: number) => new Array<number>(length).fill(0)
  /** The hour of the week (UTC) from Monday 00:00; 1 January 1970 was a Thursday. */
  const weekHourOf = (ms: number) => (Math.floor(ms / 3_600_000) + 72) % 168
  const readInWeek = zeros(168)
  const readOn = zeros(chartDays.length)
  for (const [index, { ms, day, ids }] of onlineInOrder.entries()) {
    const hour = hourOf(ms)
    const weekHour = weekHourOf(ms)
    const date = dayIndex.get(day)!
    readAt[hour]++
    readInWeek[weekHour]++
    readOn[date]++
    for (const id of ids) {
      let one = on.get(id)
      if (!one) on.set(id, (one = { hours: zeros(24), week: zeros(168), daily: zeros(chartDays.length), bits: new Uint32Array(Math.ceil(onlineInOrder.length / 32)), readings: 0, days: new Set(), last: 0 }))
      one.hours[hour]++
      one.week[weekHour]++
      one.daily[date]++
      one.bits[index >> 5] |= 1 << (index & 31)
      one.readings++
      one.days.add(day)
      one.last = ms
    }
  }

  const atHome = (id: string, town: WorldTown | null) => Boolean(town && homes.get(id)?.town === town)
  const isAzanian = (id: string) => {
    const home = homes.get(id)
    return Boolean(home && isOurs(home.town))
  }
  const nationOf = (id: string) => homes.get(id)?.town.nation ?? null
  const company = companyOf({ readings, fights, nationOf, homeOf: (id) => homes.get(id)?.town ?? null })

  /** Those with the most readings: so many from abroad and so many of Azania's own, so that leaving these out shows in no list's length. */
  const mostOf = <T extends { readings: number }>(all: [string, T][], many: number): [string, T][] => {
    const sorted = all.sort((a, b) => b[1].readings - a[1].readings)
    const [ours, abroad] = [true, false].map((which) => sorted.filter(([id]) => isAzanian(id) === which).slice(0, many))
    return [...abroad, ...ours].sort((a, b) => b[1].readings - a[1].readings)
  }

  // Who has to do with whom: of the company they keep, of those they fight beside and of those they fight, the closest.
  const ties = new Map<string, { other: string; tie: Tie; as: TieKind }[]>()
  for (const [pair, tie] of company.ties) {
    const [a, b] = pair.split('\n')
    // At peace, for all that's known: what's left once the meetings of enemies are taken off.
    const calm = tie.meetings - tie.clashes - tie.unclear
    const as: TieKind | null =
      calm * 2 > tie.meetings && (tie.moved >= COMPANY.moved || (calm >= COMPANY.meetings && tie.readings >= COMPANY.readings && tie.days >= COMPANY.days))
        ? 'company'
        : Math.max(tie.beside, tie.against) >= COMPANY.battles
          ? tie.beside >= tie.against
            ? 'beside'
            : 'against'
          : tie.clashes + tie.unclear >= COMPANY.meetings
            ? 'unclear'
            : null
    if (as) for (const [id, other] of [[a, b], [b, a]]) ties.set(id, [...(ties.get(id) ?? []), { other, tie, as }])
  }
  /** How much there is to a tie, to rank it by: of battles, the share of both's that they had in common, so that it isn't only whoever fights most. */
  const closeness = (id: string, { other, tie, as }: { other: string; tie: Tie; as: TieKind }): number =>
    as === 'company' || as === 'unclear' ? tie.meetings + 2 * tie.moved + 2 * (tie.places - 1) + tie.beside : tie[as] ** 2 / Math.sqrt((company.fought.get(id) ?? 1) * (company.fought.get(other) ?? 1))
  const withOf = (id: string): PlayerFile['with'] =>
    (['company', 'beside', 'against', 'unclear'] as const).flatMap((as) => {
      const sorted = (ties.get(id) ?? []).filter((one) => one.as === as).sort((a, b) => closeness(id, b) - closeness(id, a))
      return [false, true]
        .flatMap((which) => sorted.filter(({ other }) => isAzanian(other) === which).slice(0, TIES_TOLD))
        .sort((a, b) => closeness(id, b) - closeness(id, a))
        .map(({ other, tie }) => ({ name: names.get(other)!, nation: nationOf(other), ...(isAzanian(other) && { ours: true as const }), ...tie, as, sure: sureOfTie(as, tie), ...(tie.against > 0 && sameNation(nationOf(id), nationOf(other)) && { formerly: true as const }) }))
    })

  const warsOf = (id: string): NonNullable<PlayerFile['wars']> => {
    const all = [...company.sides.get(id)!.values()].sort((a, b) => b.for + b.against - a.for - a.against)
    const isHome = (name: string) => sameNation(name, homeNation)
    return [false, true].flatMap((ours) =>
      all.filter(({ name }) => isHome(name) === ours).slice(0, WARS_TOLD).map(({ name, ...sides }) => ({ nation: name, ...(ours && { ours: true as const }), ...sides })),
    )
  }

  // How they get about: the trips each makes, and each nation's.
  type Trips = { from: End; to: End; trips: number; jumps: number; days: Set<string>; players: Set<string> }
  const nationTrips = new Map<string, Map<string, Trips>>()
  const endOf = (at: Point): End & { id: string } => {
    const town = findTown(at)
    return { id: town ? (town.id ?? town.name) : `${Math.floor(at[0] / WILDS)},${Math.floor(at[1] / WILDS)}`, town: town?.name ?? null, near: town ? null : nearest(at), at }
  }
  const usual = (trips: Map<string, Trips> | undefined, many: number, players = 1) =>
    [...(trips?.values() ?? [])]
      .filter((one) => one.trips >= ROUTE.trips && one.days.size >= ROUTE.days && one.players.size >= players)
      .sort((a, b) => b.trips - a.trips)
      .slice(0, many)
      .map(({ from, to, trips, jumps, days, players }) => ({ from, to, trips, days: days.size, jump: jumps * 2 > trips, players: players.size }))
  const waysOf = (id: string): Pick<PlayerFile, 'trail' | 'routes'> => {
    const stops = stopsOf(seen.get(id) ?? [])
    const mine = new Map<string, Trips>()
    const nation = nationOf(id)
    if (nation && !nationTrips.has(nationKey(nation))) nationTrips.set(nationKey(nation), new Map())
    for (const trip of tripsOf(stops)) {
      const [{ id: a, ...from }, { id: b, ...to }] = [endOf(trip.from.at), endOf(trip.to.at)].sort((one, other) => one.id.localeCompare(other.id))
      if (a === b) continue
      for (const trips of nation ? [mine, nationTrips.get(nationKey(nation))!] : [mine]) {
        const route = trips.get(`${a}|${b}`) ?? { from, to, trips: 0, jumps: 0, days: new Set<string>(), players: new Set<string>() }
        route.trips++
        if (trip.jump) route.jumps++
        route.days.add(dayOf(trip.to.from))
        route.players.add(id)
        trips.set(`${a}|${b}`, route)
      }
    }
    const recent = stops.filter((stop) => now - stop.to <= TRAIL.ms).slice(-TRAIL.stops)
    const routes = usual(mine, ROUTE.told).map(({ players: _, ...route }) => route)
    return { ...(recent.length >= TRAIL.least && { trail: packTrail(recent) }), ...(routes.length && { routes }) }
  }

  // Who's on when who else is: more than their hours, and more than the days they play, would have it.
  const peers = new Map<string, [string, { readings: number; days: number; lift: number }][]>()
  const regulars = [...on].filter(([, times]) => times.days.size >= PEERS.days && times.readings >= PEERS.readings)
  regulars.forEach(([a, one], i) => {
    for (const [b, other] of regulars.slice(i + 1)) {
      let readings = 0
      for (let word = 0; word < one.bits.length; word++) readings += ones(one.bits[word] & other.bits[word])
      if (readings < PEERS.readings) continue
      const chance = (mine: number[], theirs: number[], read: number[]) => mine.reduce((sum, count, at) => sum + (read[at] ? (count * theirs[at]) / read[at] : 0), 0)
      const lift = readings / Math.max(chance(one.hours, other.hours, readAt), chance(one.daily, other.daily, readOn))
      if (lift < PEERS.lift) continue
      const together = new Set<string>()
      onlineInOrder.forEach(({ day }, index) => {
        if (one.bits[index >> 5] & other.bits[index >> 5] & (1 << (index & 31))) together.add(day)
      })
      if (together.size < PEERS.days) continue
      for (const [id, whom] of [[a, b], [b, a]]) peers.set(id, [...(peers.get(id) ?? []), [whom, { readings, days: together.size, lift: round(lift, 1) }]])
    }
  })

  // The session a reading fell in, by the server's clock, worked out once an hour of the record.
  const sessionAt = new Map<number, { hour: number; start: number } | null>()
  const sessionOf = (ms: number) => {
    const hour = Math.floor(ms / 3_600_000)
    if (!sessionAt.has(hour)) {
      const clock = sessionClock(hour * 3_600_000)
      sessionAt.set(hour, clock.on ? { hour: serverClock(clock.start).hour, start: clock.start } : null)
    }
    return sessionAt.get(hour)!
  }
  /** The sessions read, by their hour, and which of them each player was on for. */
  const sessionsHeld = new Map<number, Set<number>>()
  const came = new Map<string, Map<number, Set<number>>>()
  const put = (map: Map<number, Set<number>>, hour: number, start: number) => map.set(hour, (map.get(hour) ?? new Set<number>()).add(start))
  for (const { ms, ids } of onlineInOrder) {
    const session = sessionOf(ms)
    if (!session) continue
    put(sessionsHeld, session.hour, session.start)
    for (const id of ids) {
      if (!came.has(id)) came.set(id, new Map())
      put(came.get(id)!, session.hour, session.start)
    }
  }

  const players: PlayerFile[] = []
  for (const [id, times] of on) {
    const list = seen.get(id) ?? []
    const home = homes.get(id)
    const places = new Map<string, { town: WorldTown | null; chunks: Map<string, { at: Point; readings: number }>; readings: number; hours: number[] }>()
    for (const one of list) {
      const where = one.town ? `town:${one.town.id ?? one.town.name}` : `wilds:${Math.floor(one.at[0] / WILDS)},${Math.floor(one.at[1] / WILDS)}`
      const place = places.get(where) ?? { town: one.town, chunks: new Map<string, { at: Point; readings: number }>(), readings: 0, hours: new Array<number>(24).fill(0) }
      const chunk = place.chunks.get(one.at.join()) ?? { at: one.at, readings: 0 }
      chunk.readings++
      place.chunks.set(one.at.join(), chunk)
      place.readings++
      place.hours[hourOf(one.ms)]++
      places.set(where, place)
    }
    const last = list.at(-1)
    const seenDays = new Set(list.map((one) => one.day)).size
    players.push({
      name: names.get(id)!,
      town: home?.town.name ?? null,
      nation: home?.town.nation ?? null,
      mayor: Boolean(home?.town.ruler && key(home.town.ruler) === id),
      ...(isAzanian(id) && { ours: true as const }),
      seen: times.last,
      last: last ? { at: last.at, ms: last.ms } : null,
      readings: list.length,
      days: seenDays,
      sure: sureOf(list.length, seenDays),
      places: [...places.values()]
        .sort((a, b) => b.readings - a.readings)
        .slice(0, 4)
        .map((place) => {
          const at = [...place.chunks.values()].sort((a, b) => b.readings - a.readings)[0].at
          return { town: place.town?.name ?? null, near: place.town ? null : nearest(at), at, readings: place.readings, share: round(place.readings / list.length), hours: place.hours }
        }),
      hours: times.hours.map((count, hour) => (readAt[hour] ? round(count / readAt[hour]) : null)),
      online: { readings: times.readings, days: times.days.size, sure: sureOf(times.readings, times.days.size) },
      with: withOf(id),
      ...(company.fought.has(id) && { fought: company.fought.get(id)!, wars: warsOf(id) }),
      ...waysOf(id),
      ...(times.days.size >= CHART_DAYS && {
        week: chart(times.week.map((count, at) => (readInWeek[at] ? (count / readInWeek[at]) * TOP_SHARE : null))),
        daily: chart(times.daily.map((count, at) => (count / readOn[at]) * TOP_SHARE)),
        attended: RULES.sessionHours.flatMap((hour) => {
          const of = sessionsHeld.get(hour)?.size
          return of ? [{ hour, came: came.get(id)?.get(hour)?.size ?? 0, of }] : []
        }),
      }),
      ...(peers.has(id) && {
        peers: mostOf(
          peers.get(id)!.sort((a, b) => b[1].readings * Math.log(b[1].lift) - a[1].readings * Math.log(a[1].lift)).slice(0, 4 * PEERS.told),
          PEERS.told,
        ).map(([other, pair]) => ({ name: names.get(other)!, nation: nationOf(other), ...(isAzanian(other) && { ours: true as const }), ...pair })),
      }),
    })
  }
  players.sort((a, b) => b.seen - a.seen || a.name.localeCompare(b.name))

  // How many of each town and nation were on at each reading, counted in one pass: by the hour, and by the session it fell in.
  type Tally = { onAt: number[]; week: number[]; days: Set<string>[]; sessions: Map<number, { total: number; most: number; byDay: Map<number, number> }> }
  const tallies = new Map<string, Tally>()
  const sessionRead = new Map<number, { readings: number; days: Set<string> }>()
  const groupsOf = new Map<string, string[]>()
  const groups = (id: string): string[] => {
    let known = groupsOf.get(id)
    if (!known) {
      const town = homes.get(id)?.town
      known = town ? [`town:${town.id ?? town.name}`, ...(town.nation ? [`nation:${nationKey(town.nation)}`] : [])] : []
      groupsOf.set(id, known)
    }
    return known
  }
  for (const { ms, day, ids } of onlineInOrder) {
    const session = sessionOf(ms)
    if (session) {
      const read = sessionRead.get(session.hour) ?? { readings: 0, days: new Set<string>() }
      read.readings++
      read.days.add(day)
      sessionRead.set(session.hour, read)
    }
    const counts = new Map<string, number>()
    const date = dayIndex.get(day)!
    for (const id of ids)
      for (const group of groups(id)) {
        counts.set(group, (counts.get(group) ?? 0) + 1)
        if (!tallies.has(group)) tallies.set(group, { onAt: zeros(24), week: zeros(168), days: chartDays.map(() => new Set<string>()), sessions: new Map() })
        tallies.get(group)!.days[date].add(id)
      }
    for (const [group, count] of counts) {
      const tally = tallies.get(group)!
      tally.onAt[hourOf(ms)] += count
      tally.week[weekHourOf(ms)] += count
      if (session) {
        const entry = tally.sessions.get(session.hour) ?? { total: 0, most: 0, byDay: new Map<number, number>() }
        entry.total += count
        entry.most = Math.max(entry.most, count)
        entry.byDay.set(session.start, Math.max(entry.byDay.get(session.start) ?? 0, count))
        tally.sessions.set(session.hour, entry)
      }
    }
  }
  /** The residents of a town (`town:<id>`) or nation (`nation:<key>`) online at each session, and by the hour. */
  const strength = (group: string): { sessions: SessionCount[]; hours: (number | null)[] } => {
    const tally = tallies.get(group)
    return {
      sessions: RULES.sessionHours.flatMap((hour) => {
        const read = sessionRead.get(hour)
        if (!read) return []
        const { total, most } = tally?.sessions.get(hour) ?? { total: 0, most: 0 }
        return [{ hour, average: round(total / read.readings, 1), most, readings: read.readings, days: read.days.size, sure: sureOf(read.readings, read.days.size) }]
      }),
      hours: readAt.map((read, hour) => (read ? round((tally?.onAt[hour] ?? 0) / read, 1) : null)),
    }
  }

  const dailyOf = (group: string): Charted => chart(chartDays.map((_, at) => tallies.get(group)?.days[at].size ?? 0))
  /** A nation's figures for its charts: the hour of the week, day by day, and each battle session by the day it began on. */
  const chartsOf = (group: string): Pick<NationFile, 'week' | 'daily' | 'history'> => {
    const tally = tallies.get(group)
    return {
      week: readInWeek.map((read, at) => (read ? round((tally?.week[at] ?? 0) / read, 1) : null)),
      daily: dailyOf(group),
      history: RULES.sessionHours.map((hour) => {
        const held = new Map([...(sessionsHeld.get(hour) ?? [])].map((start) => [dayOf(start), start]))
        return { hour, most: chart(chartDays.map((day) => (held.has(day) ? (tally?.sessions.get(hour)?.byDay.get(held.get(day)!) ?? 0) : null))) }
      }),
    }
  }

  const lastSeen = (name: string | null): number | null => {
    if (!name) return null
    return on.get(key(name))?.last ?? lastDay.get(key(name)) ?? null
  }
  const visits = new Map<WorldTown, Map<string, { readings: number; days: Set<string>; last: number }>>()
  for (const [id, list] of seen) {
    const nation = nationOf(id)
    for (const one of list) {
      if (!one.town || one.town.kind !== 'town' || atHome(id, one.town) || sameNation(nation, one.town.nation)) continue
      const guests = visits.get(one.town) ?? new Map<string, { readings: number; days: Set<string>; last: number }>()
      const guest = guests.get(id) ?? { readings: 0, days: new Set<string>(), last: 0 }
      guest.readings++
      guest.days.add(one.day)
      guest.last = one.ms
      guests.set(id, guest)
      visits.set(one.town, guests)
    }
  }
  const settled = world.towns.filter((town) => town.kind === 'town')
  const towns: TownFile[] = settled.map((town) => {
    const strong = strength(`town:${town.id ?? town.name}`)
    return {
      id: town.id ?? town.name,
      name: town.name,
      nation: town.nation,
      ...(isOurs(town) && { ours: true as const }),
      residents: town.residents,
      chunks: town.chunks,
      bank: town.bank,
      ruler: town.ruler,
      rulerSeen: lastSeen(town.ruler),
      sessions: town.nation ? null : strong.sessions,
      hours: strong.hours,
      daily: dailyOf(`town:${town.id ?? town.name}`),
      visitors: mostOf([...(visits.get(town) ?? [])], 8)
        .map(([id, guest]) => ({ name: names.get(id)!, nation: nationOf(id), ...(isAzanian(id) && { ours: true as const }), readings: guest.readings, days: guest.days.size, last: guest.last })),
    }
  })

  const nations: NationFile[] = world.nations
    .map((nation) => ({
      name: nation.name,
      ...(sameNation(nation.name, homeNation) && { ours: true as const }),
      stance: stanceOf(nation.name),
      towns: nation.towns,
      residents: nation.residents,
      seen: players.filter((player) => sameNation(player.nation, nation.name)).length,
      ...strength(`nation:${nationKey(nation.name)}`),
      ...chartsOf(`nation:${nationKey(nation.name)}`),
      routes: usual(nationTrips.get(nationKey(nation.name)), ROUTE.nation, 2),
    }))

  // What there is between nations: in battle, and by the company their players keep.
  const nationName = new Map(world.nations.map((nation) => [nationKey(nation.name), nation.name]))
  const pairs = new Map<string, Omit<Between, 'a' | 'b'>>([...company.nations].map(([pair, tie]) => [pair, { ...tie, company: 0 }]))
  for (const [id, list] of ties)
    for (const { other, as } of list) {
      const [a, b] = [nationOf(id), nationOf(other)]
      // Each tie is held by both of its players.
      if (as !== 'company' || id > other || !a || !b || sameNation(a, b)) continue
      const pair = [nationKey(a), nationKey(b)].sort().join('\n')
      const known = pairs.get(pair) ?? { beside: 0, against: 0, last: null, company: 0 }
      pairs.set(pair, { ...known, company: known.company + 1 })
    }
  const between = [...pairs].flatMap(([pair, tie]): Between[] => {
    const [a, b] = pair.split('\n').map((id) => nationName.get(id))
    return a && b ? [{ a, b, ...((sameNation(a, homeNation) || sameNation(b, homeNation)) && { ours: true as const }), ...tie }] : []
  })
  between.sort((one, other) => other.beside + other.against - one.beside - one.against || other.company - one.company)

  // Where people gather, told anew for each who may be told: a nation's own, everyone from abroad, and, where Azania's were there too, everyone.
  const placesOf = (of: string | null, among: (id: string) => boolean, many: number, ours = false): GatheringPlace[] =>
    company
      .gatherings(among)
      .filter((place) => place.readings >= GATHERINGS.readings && (of !== null || !ours || place.who.some(([id]) => isAzanian(id))))
      .sort((a, b) => b.readings - a.readings || b.most - a.most)
      .slice(0, many)
      .map(({ town, at, battle, clashes, readings, days, most, last, hours, who }) => ({
        of,
        ...(ours && { ours: true as const }),
        town: town?.name ?? null,
        near: town ? null : nearest(at),
        at,
        mood: battle ? 'battle' : clashes * 2 > readings ? 'clash' : 'calm',
        readings,
        days,
        sure: sureOf(readings * 3, days * 2),
        most,
        last,
        hours,
        people: who.length,
        who: who.slice(0, GATHERINGS.who).map(([id, count]) => ({ name: names.get(id)!, nation: nationOf(id), ...(isAzanian(id) && { ours: true as const }), readings: count })),
      }))
  const about = new Set([...seen.keys()].map((id) => nationOf(id)).filter((nation) => nation !== null).map(nationKey))
  const gatheringPlaces = [
    ...placesOf(null, (id) => !isAzanian(id), GATHERINGS.told),
    ...placesOf(null, () => true, GATHERINGS.told, true),
    ...world.nations
      .filter((nation) => about.has(nationKey(nation.name)))
      .flatMap((nation) => placesOf(nation.name, (id) => sameNation(nationOf(id), nation.name) && isAzanian(id) === sameNation(nation.name, homeNation), GATHERINGS.nation, sameNation(nation.name, homeNation))),
  ]

  // What's new.
  const findings: Finding[] = []
  const heed = (nation: string | null): number => {
    const stance = stanceOf(nation)
    return stance ? { war: 3, hostile: 2.5, tense: 2, ally: 0.8, friendly: 0.8 }[stance] : 1
  }
  const find = (nation: string | null, weight: number, found: Found, ours = false) =>
    findings.push({ nation, stance: stanceOf(nation), weight: round(weight * heed(nation)), ...(ours && { ours: true as const }), ...found })

  const azanian = homed.filter(isOurs)
  const gatherings = new Map<string, Extract<Finding, { kind: 'gathering' }>>()
  for (const { ms, here } of readings) {
    if (now - ms > DAY) continue
    const groups = new Map<string, { nation: string; near: WorldTown; at: Point; players: string[] }>()
    for (const one of here) {
      const nation = nationOf(one.id)
      // Not in their own claims, nor where everyone passes through.
      if (!nation || isAzanian(one.id) || stanceOf(nation) === 'ally' || (one.town && (one.town.kind !== 'town' || sameNation(one.town.nation, nation)))) continue
      const near = azanian.find((town) => one.town === town || apart(one.at, town.home!) <= GATHERING.blocks)
      if (!near) continue
      const id = `${nationKey(nation)}|${near.name}`
      const group = groups.get(id) ?? { nation, near, at: one.at, players: [] }
      group.players.push(names.get(one.id)!)
      groups.set(id, group)
    }
    for (const [id, group] of groups) {
      if (group.players.length < GATHERING.players) continue
      const known = gatherings.get(id)
      if (known) {
        known.last = ms
        known.readings++
        known.players = [...new Set([...known.players, ...group.players])]
      } else
        gatherings.set(id, { kind: 'gathering', nation: group.nation, stance: stanceOf(group.nation), weight: round(10 * heed(group.nation)), near: group.near.name, at: group.at, players: group.players, first: ms, last: ms, readings: 1 })
    }
  }
  findings.push(...gatherings.values())

  const today = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`)
  const before = (daysAgo: number) => census.find((one) => one.day === new Date(today - daysAgo * DAY).toISOString().slice(0, 10))?.towns ?? null
  const current = dayTownsOf(world)
  const yesterday = before(1)
  if (yesterday) {
    for (const [id, [name, nation]] of Object.entries(current)) {
      const old = yesterday[id]
      if (!old) find(nation, 2, { kind: 'founded', town: name })
      else if (!sameNation(old[1], nation) && (old[1] || nation)) find(nation ?? old[1], 5, { kind: 'moved', town: name, from: old[1], to: nation })
    }
    for (const [id, [name, nation]] of Object.entries(yesterday)) if (!current[id]) find(nation, 5, { kind: 'fallen', town: name })
  }
  const week = before(7)
  if (week) {
    for (const town of settled) {
      const old = week[town.id ?? town.name]
      if (!old) continue
      const [, , , residents, chunks, bank] = old
      const lost = (from: number, to: number, share: number, least: number) => from - to >= least && to <= from * (1 - share)
      if (lost(residents, town.residents, 0.2, 3)) find(town.nation, 4, { kind: 'residents', town: town.name, from: residents, to: town.residents, days: 7 }, isOurs(town))
      if (lost(chunks, town.chunks, 0.2, 10)) find(town.nation, 3, { kind: 'chunks', town: town.name, from: chunks, to: town.chunks, days: 7 }, isOurs(town))
      if (bank !== null && town.bank !== null && lost(bank, town.bank, 0.5, 5000)) find(town.nation, 3, { kind: 'bank', town: town.name, from: bank, to: town.bank, days: 7 }, isOurs(town))
    }
  }
  // Silence says something only once the record is long enough to have heard them.
  const since = recorded[0]?.day ?? null
  const onlineSince = onlineInOrder[0]?.day ?? null
  const heardFrom = [since, onlineSince].filter((day) => day !== null).sort()[0]
  const span = heardFrom ? (now - Date.parse(`${heardFrom}T00:00:00Z`)) / DAY : 0
  if (span >= MAYOR_QUIET_DAYS) {
    for (const town of settled) {
      if (!town.ruler || town.residents < 3) continue
      const last = lastSeen(town.ruler)
      if (last === null || now - last >= MAYOR_QUIET_DAYS * DAY) find(town.nation, 0.5 + Math.min(0.4, town.residents / 50), { kind: 'mayor', town: town.name, player: town.ruler, seen: last, days: Math.floor(last === null ? span : (now - last) / DAY) }, isOurs(town))
    }
  }
  for (const player of players) {
    const ago = now - player.seen
    // Said for a week after they fall quiet, not for as long as the record remembers them.
    if (player.online.days >= QUIET.seenDays && ago >= QUIET.days * DAY && ago < 2 * QUIET.days * DAY) find(player.nation, (player.mayor ? 2 : 1) + Math.min(0.9, player.online.days / 40), { kind: 'quiet', player: player.name, town: player.town, seen: player.seen, readings: player.online.readings }, player.ours)
  }
  findings.sort((a, b) => b.weight - a.weight)
  // Azania's own are counted apart, so that they take no place from those abroad.
  const told = [false, true].flatMap((ours) => {
    const gone = { mayor: 0, quiet: 0 }
    return findings.filter((finding) => Boolean(finding.ours) === ours && ((finding.kind !== 'mayor' && finding.kind !== 'quiet') || ++gone[finding.kind] <= GONE_TOLD)).slice(0, FINDINGS_TOLD)
  })
  told.sort((a, b) => b.weight - a.weight)

  return {
    version: REPORT_VERSION,
    at: now,
    since,
    days: new Set(readings.map((reading) => reading.day)).size,
    readings: readings.length,
    online: { since: onlineSince, days: new Set(onlineInOrder.map((reading) => reading.day)).size, readings: onlineInOrder.length },
    charts: { days: chartDays },
    gatherings: gatheringPlaces,
    between,
    findings: told,
    players,
    towns,
    nations,
  }
}

/**
 * The report as someone with this clearance may read it. Azania's own are
 * in it only for a director, whatever nations the reader is cleared for;
 * and for someone cleared for certain nations, nobody and nowhere of
 * another is named.
 */
export function reportFor(report: Report, { nations, home }: Clearance): Report {
  const cleared = nations && new Set(nations.map(nationKey))
  const abroad = (nation: string | null) => !cleared || (nation !== null && cleared.has(nationKey(nation)))
  const may = (one: { ours?: true; nation: string | null }) => (one.ours ? home : abroad(one.nation))
  // With Azania's own counted, a place is told once, the fuller way.
  const placeKey = (one: GatheringPlace) => (one.mood === 'battle' ? `battle|${one.at.join()}` : (one.town ?? one.at.map((block) => Math.floor(block / 128)).join()))
  const fuller = new Set(home ? report.gatherings?.filter((one) => one.ours && one.of === null).map(placeKey) : [])
  const gatherings = report.gatherings?.filter((one) =>
    one.of === null && cleared ? false : one.ours ? home : (one.of === null || abroad(one.of)) && !(one.of === null && fuller.has(placeKey(one))),
  )
  if (!nations && home) return { ...report, ...(gatherings && { gatherings }) }
  // Azania's own beside another nation still needs that one cleared.
  const ourNation = report.nations.find((nation) => nation.ours)?.name ?? null
  const between = report.between?.filter(({ a, b, ours }) => (!ours || home) && [a, b].every((nation) => (home && sameNation(nation, ourNation)) || abroad(nation)))
  return {
    ...report,
    ...(gatherings && { gatherings }),
    ...(between && { between }),
    findings: report.findings.filter((finding) => may(finding) && (!cleared || finding.ours || finding.kind !== 'moved' || ((!finding.from || abroad(finding.from)) && (!finding.to || abroad(finding.to))))),
    players: report.players.filter(may).map((player) => ({ ...player, with: player.with.filter(may), ...(player.peers && { peers: player.peers.filter(may) }), ...(player.wars && { wars: player.wars.filter(may) }) })),
    towns: report.towns.filter(may).map((town) => ({ ...town, visitors: town.visitors.filter(may) })),
    nations: report.nations.filter((nation) => (nation.ours ? home : abroad(nation.name))),
  }
}
