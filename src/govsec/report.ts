import { nationKey, relationWith, sameNation } from '../maps/abroad'
import { RULES, serverClock, sessionClock } from '../maps/battle'
import type { Relation } from '../maps/data'
import { inOutlines, type Point } from '../maps/geo'
import type { Stance } from '../maps/registry'
import { SLOT_MINUTES } from '../maps/slots'
import type { World, WorldTown } from '../maps/world'
import { middleOf, slotsRead, unpackSightings, type DaySightings } from './record'

/**
 * What Azeegle GovSec makes of its record (src/govsec/record.ts): where
 * players abroad usually are and when, who they're seen with, how many of a
 * nation are on in each battle session, who visits a town, and what changed.
 * Everything is counted from readings of the public map, and every finding
 * carries how many readings and days it rests on, and so how sure it is
 * (sureOf). In-game only: hours are the readings' own, in UTC, and nothing
 * is inferred from them about the person playing. Azania's own residents
 * aren't in it, but as the ones a gathering is near. Pure; src/lib/govsec.ts
 * runs it.
 */

/** Together: this near each other at the same reading. */
const TOGETHER_BLOCKS = 64
/** Company counts from this many readings together, on two days at least. */
const COMPANY_READINGS = 6
/** A gathering: this many of one nation, this near a town of Azania's, at one reading. */
const GATHERING = { players: 3, blocks: 400 }
/** Quiet: seen on this many days of the record, and not in the last `days`. */
const QUIET = { seenDays: 4, days: 7 }
const MAYOR_QUIET_DAYS = 14
/** Mayors unseen are many, and old news by the next day: only the weightiest are told, after what changed; every town's file says it of its own. */
const MAYORS_TOLD = 8
/** Places in open country are told apart by squares this wide. */
const WILDS = 256
const DAY = 86_400_000

export type Sure = 'low' | 'fair' | 'good'
/** How sure a finding is, by what it rests on. */
export const sureOf = (readings: number, days: number): Sure =>
  readings >= 60 && days >= 10 ? 'good' : readings >= 15 && days >= 4 ? 'fair' : 'low'

/** A town on a day: name, nation, ruler, residents, chunks, bank; by Towny's id (or its name). */
export type DayTowns = Record<string, [string, string | null, string | null, number, number, number | null]>

export type RecordedDay = {
  day: string
  read: string
  sightings: DaySightings | null
  /** How often each was seen, for a day whose positions were let go. */
  counts: Record<string, number> | null
}

/** A place someone is often seen: a town's claims, or open country near one. `at` is the middle of the chunk they're most in there; `hours`, how many of its readings fell in each hour of the day (UTC). */
export type Place = { town: string | null; near: string | null; at: Point; readings: number; share: number; hours: number[] }

export type PlayerFile = {
  name: string
  town: string | null
  nation: string | null
  mayor: boolean
  /** Where and when last seen; `at` null when only the day is still known (seen is then that day's start). */
  seen: number
  at: Point | null
  readings: number
  days: number
  sure: Sure
  places: Place[]
  /** For each hour of the day (UTC), the share of its readings they were on the map in, 0–1; null where none was made. */
  hours: (number | null)[]
  with: { name: string; nation: string | null; readings: number; days: number }[]
}

/** A battle session by the server's clock: how many of a nation (or a town without one) were on, on average and at most. */
export type SessionCount = { hour: number; average: number; most: number; readings: number; days: number; sure: Sure }

export type NationFile = {
  name: string
  stance: Stance | null
  towns: number
  residents: number
  /** Its players seen in the record. */
  seen: number
  sessions: SessionCount[]
  /** Its residents on the map by the hour (UTC), on average; null where nothing was read. */
  hours: (number | null)[]
}

export type TownFile = {
  id: string
  name: string
  nation: string | null
  residents: number
  chunks: number
  bank: number | null
  ruler: string | null
  /** When its mayor was last seen; null for not in the record. */
  rulerSeen: number | null
  /** For a town without a nation, its own; else its nation's say it. */
  sessions: SessionCount[] | null
  hours: (number | null)[]
  /** People from elsewhere seen in its claims. */
  visitors: { name: string; nation: string | null; readings: number; days: number; last: number }[]
}

/** What a finding is of, by its kind; its nation, Azania's stance to it, and how much it weighs beside the others go with it. */
type Found =
  | { kind: 'gathering'; near: string; at: Point; players: string[]; first: number; last: number; readings: number }
  | { kind: 'founded'; town: string }
  | { kind: 'fallen'; town: string }
  | { kind: 'moved'; town: string; from: string | null; to: string | null }
  | { kind: 'residents' | 'chunks' | 'bank'; town: string; from: number; to: number; days: number }
  | { kind: 'mayor'; town: string; player: string; seen: number | null; days: number }
  | { kind: 'quiet'; player: string; town: string | null; seen: number; readings: number }

export type Finding = { nation: string | null; stance: Stance | null; weight: number } & Found

export type Report = {
  at: number
  /** The first day of the record, how many days it has positions for, and how many readings those rest on. */
  since: string | null
  days: number
  readings: number
  findings: Finding[]
  players: PlayerFile[]
  towns: TownFile[]
  nations: NationFile[]
}

export const dayTownsOf = (world: World): DayTowns =>
  Object.fromEntries(
    world.towns.filter((town) => town.kind === 'town').map((town) => [town.id ?? town.name, [town.name, town.nation, town.ruler, town.residents, town.chunks, town.bank]]),
  )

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

type Seen = { ms: number; day: string; at: Point; town: WorldTown | null }
type Resident = { name: string; town: WorldTown }

export function reportOf({
  now,
  days,
  towns: census,
  world,
  ours,
  relations,
}: {
  now: number
  days: RecordedDay[]
  /** The towns as they were, by day: at least yesterday's and a week ago's, where kept. */
  towns: { day: string; towns: DayTowns }[]
  world: World
  /** Azania's towns: Towny's ids and names. */
  ours: { townyId?: string | null; name: string }[]
  relations: Relation[]
}): Report {
  const ourIds = new Set(ours.map((town) => town.townyId).filter(Boolean))
  const ourNames = new Set(ours.map((town) => key(town.name)))
  const isOurs = (town: WorldTown) => (town.id ? ourIds.has(town.id) : false) || ourNames.has(key(town.name))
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
  const readings: { ms: number; day: string; here: { id: string; at: Point; town: WorldTown | null }[] }[] = []
  /** The last day someone was seen on, for days whose positions are gone. */
  const lastDay = new Map<string, number>()
  const recorded = [...days].sort((a, b) => a.day.localeCompare(b.day))
  for (const { day, read, sightings, counts } of recorded) {
    const start = Date.parse(`${day}T00:00:00Z`)
    if (!sightings) {
      for (const [name, count] of Object.entries(counts ?? {})) if (count) lastDay.set(key(name), start)
      continue
    }
    const slots = new Map(slotsRead(read).map((slot) => [slot, { ms: start + slot * SLOT_MINUTES * 60_000, day, here: [] as (typeof readings)[number]['here'] }]))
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
        reading.here.push({ id, at, town })
      }
      seen.set(id, list)
    }
    readings.push(...slots.values())
  }

  const hourOf = (ms: number) => new Date(ms).getUTCHours()
  const readAt = new Array<number>(24).fill(0)
  for (const reading of readings) readAt[hourOf(reading.ms)]++

  // Who's seen with whom, away from either's own town and from where everyone passes through (spawn, the trading outposts, a siege's crowd counts).
  const company = new Map<string, Map<string, { readings: number; days: Set<string> }>>()
  const atHome = (id: string, town: WorldTown | null) => Boolean(town && homes.get(id)?.town === town)
  for (const { day, here } of readings) {
    const out = here.filter((one) => !one.town || (one.town.kind === 'town' && !atHome(one.id, one.town)))
    out.forEach((one, i) => {
      for (const other of out.slice(i + 1)) {
        if (apart(one.at, other.at) > TOGETHER_BLOCKS) continue
        for (const [a, b] of [[one.id, other.id], [other.id, one.id]]) {
          const pairs = company.get(a) ?? new Map<string, { readings: number; days: Set<string> }>()
          const pair = pairs.get(b) ?? { readings: 0, days: new Set<string>() }
          pair.readings++
          pair.days.add(day)
          pairs.set(b, pair)
          company.set(a, pairs)
        }
      }
    })
  }

  const isAzanian = (id: string) => {
    const home = homes.get(id)
    return Boolean(home && isOurs(home.town))
  }
  const nationOf = (id: string) => homes.get(id)?.town.nation ?? null

  const players: PlayerFile[] = []
  for (const [id, list] of seen) {
    if (!list.length || isAzanian(id)) continue
    const home = homes.get(id)
    const places = new Map<string, { town: WorldTown | null; chunks: Map<string, { at: Point; readings: number }>; readings: number; hours: number[] }>()
    const onAt = new Array<number>(24).fill(0)
    for (const one of list) {
      onAt[hourOf(one.ms)]++
      const where = one.town ? `town:${one.town.id ?? one.town.name}` : `wilds:${Math.floor(one.at[0] / WILDS)},${Math.floor(one.at[1] / WILDS)}`
      const place = places.get(where) ?? { town: one.town, chunks: new Map<string, { at: Point; readings: number }>(), readings: 0, hours: new Array<number>(24).fill(0) }
      const chunk = place.chunks.get(one.at.join()) ?? { at: one.at, readings: 0 }
      chunk.readings++
      place.chunks.set(one.at.join(), chunk)
      place.readings++
      place.hours[hourOf(one.ms)]++
      places.set(where, place)
    }
    const last = list[list.length - 1]
    const seenDays = new Set(list.map((one) => one.day)).size
    players.push({
      name: names.get(id)!,
      town: home?.town.name ?? null,
      nation: home?.town.nation ?? null,
      mayor: Boolean(home?.town.ruler && key(home.town.ruler) === id),
      seen: last.ms,
      at: last.at,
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
      hours: onAt.map((on, hour) => (readAt[hour] ? round(on / readAt[hour]) : null)),
      with: [...(company.get(id) ?? [])]
        .filter(([other, pair]) => pair.readings >= COMPANY_READINGS && pair.days.size >= 2 && !isAzanian(other))
        .sort((a, b) => b[1].readings - a[1].readings)
        .slice(0, 5)
        .map(([other, pair]) => ({ name: names.get(other)!, nation: nationOf(other), readings: pair.readings, days: pair.days.size })),
    })
  }
  players.sort((a, b) => b.seen - a.seen || a.name.localeCompare(b.name))

  // How many of each town and nation were on at each reading, counted in one pass: by the hour, and by the session it fell in.
  type Tally = { onAt: number[]; sessions: Map<number, { total: number; most: number }> }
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
  // The session, by the server's clock, is worked out once an hour of the record.
  const sessionAt = new Map<number, number | null>()
  for (const { ms, day, here } of readings) {
    const hour = Math.floor(ms / 3_600_000)
    if (!sessionAt.has(hour)) {
      const clock = sessionClock(hour * 3_600_000)
      sessionAt.set(hour, clock.on ? serverClock(clock.start).hour : null)
    }
    const session = sessionAt.get(hour)!
    if (session !== null) {
      const read = sessionRead.get(session) ?? { readings: 0, days: new Set<string>() }
      read.readings++
      read.days.add(day)
      sessionRead.set(session, read)
    }
    const counts = new Map<string, number>()
    for (const one of here) for (const group of groups(one.id)) counts.set(group, (counts.get(group) ?? 0) + 1)
    for (const [group, count] of counts) {
      const tally = tallies.get(group) ?? { onAt: new Array<number>(24).fill(0), sessions: new Map<number, { total: number; most: number }>() }
      tally.onAt[hourOf(ms)] += count
      if (session !== null) {
        const entry = tally.sessions.get(session) ?? { total: 0, most: 0 }
        entry.total += count
        entry.most = Math.max(entry.most, count)
        tally.sessions.set(session, entry)
      }
      tallies.set(group, tally)
    }
  }
  /** The residents of a town (`town:<id>`) or nation (`nation:<key>`) on the map at each session, and by the hour. */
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

  const lastSeen = (name: string | null): number | null => {
    if (!name) return null
    const list = seen.get(key(name))
    return list?.length ? list[list.length - 1].ms : (lastDay.get(key(name)) ?? null)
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
  const theirs = world.towns.filter((town) => town.kind === 'town' && !isOurs(town))
  const towns: TownFile[] = theirs.map((town) => {
    const strong = strength(`town:${town.id ?? town.name}`)
    return {
      id: town.id ?? town.name,
      name: town.name,
      nation: town.nation,
      residents: town.residents,
      chunks: town.chunks,
      bank: town.bank,
      ruler: town.ruler,
      rulerSeen: lastSeen(town.ruler),
      sessions: town.nation ? null : strong.sessions,
      hours: strong.hours,
      visitors: [...(visits.get(town) ?? [])]
        .filter(([id]) => !isAzanian(id))
        .sort((a, b) => b[1].readings - a[1].readings)
        .slice(0, 8)
        .map(([id, guest]) => ({ name: names.get(id)!, nation: nationOf(id), readings: guest.readings, days: guest.days.size, last: guest.last })),
    }
  })

  const ourNations = new Set(world.towns.filter((town) => isOurs(town) && town.nation).map((town) => nationKey(town.nation!)))
  const nations: NationFile[] = world.nations
    .filter((nation) => !ourNations.has(nationKey(nation.name)))
    .map((nation) => ({
      name: nation.name,
      stance: stanceOf(nation.name),
      towns: nation.towns,
      residents: nation.residents,
      seen: players.filter((player) => sameNation(player.nation, nation.name)).length,
      ...strength(`nation:${nationKey(nation.name)}`),
    }))

  // What's new.
  const findings: Finding[] = []
  const heed = (nation: string | null): number => {
    const stance = stanceOf(nation)
    return stance ? { war: 3, hostile: 2.5, tense: 2, ally: 0.8, friendly: 0.8 }[stance] : 1
  }
  const find = (nation: string | null, weight: number, found: Found) =>
    findings.push({ nation, stance: stanceOf(nation), weight: round(weight * heed(nation)), ...found })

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
    for (const town of theirs) {
      const old = week[town.id ?? town.name]
      if (!old) continue
      const [, , , residents, chunks, bank] = old
      const lost = (from: number, to: number, share: number, least: number) => from - to >= least && to <= from * (1 - share)
      if (lost(residents, town.residents, 0.2, 3)) find(town.nation, 4, { kind: 'residents', town: town.name, from: residents, to: town.residents, days: 7 })
      if (lost(chunks, town.chunks, 0.2, 10)) find(town.nation, 3, { kind: 'chunks', town: town.name, from: chunks, to: town.chunks, days: 7 })
      if (bank !== null && town.bank !== null && lost(bank, town.bank, 0.5, 5000)) find(town.nation, 3, { kind: 'bank', town: town.name, from: bank, to: town.bank, days: 7 })
    }
  }
  // Silence says something only once the record is long enough to have heard them.
  const since = recorded[0]?.day ?? null
  const span = since ? (now - Date.parse(`${since}T00:00:00Z`)) / DAY : 0
  if (span >= MAYOR_QUIET_DAYS) {
    for (const town of theirs) {
      if (!town.ruler || town.residents < 3) continue
      const last = lastSeen(town.ruler)
      if (last === null || now - last >= MAYOR_QUIET_DAYS * DAY) find(town.nation, 0.5 + Math.min(0.4, town.residents / 50), { kind: 'mayor', town: town.name, player: town.ruler, seen: last, days: Math.floor(last === null ? span : (now - last) / DAY) })
    }
  }
  for (const player of players) {
    const ago = now - player.seen
    // Said for a week after they fall quiet, not for as long as the record remembers them.
    if (player.days >= QUIET.seenDays && ago >= QUIET.days * DAY && ago < 2 * QUIET.days * DAY) find(player.nation, player.mayor ? 2 : 1, { kind: 'quiet', player: player.name, town: player.town, seen: player.seen, readings: player.readings })
  }
  findings.sort((a, b) => b.weight - a.weight)
  let mayors = 0
  const told = findings.filter((finding) => finding.kind !== 'mayor' || ++mayors <= MAYORS_TOLD).slice(0, 60)

  return { at: now, since, days: new Set(readings.map((reading) => reading.day)).size, readings: readings.length, findings: told, players, towns, nations }
}

/** The report as someone cleared for these nations alone may read it (null: for all): nobody and nowhere else named in it. */
export function reportFor(report: Report, nations: string[] | null): Report {
  if (!nations) return report
  const cleared = new Set(nations.map(nationKey))
  const may = (nation: string | null) => nation !== null && cleared.has(nationKey(nation))
  return {
    ...report,
    findings: report.findings.filter((finding) => may(finding.nation) && (finding.kind !== 'moved' || ((!finding.from || may(finding.from)) && (!finding.to || may(finding.to))))),
    players: report.players.filter((player) => may(player.nation)).map((player) => ({ ...player, with: player.with.filter((other) => may(other.nation)) })),
    towns: report.towns.filter((town) => may(town.nation)).map((town) => ({ ...town, visitors: town.visitors.filter((visitor) => may(visitor.nation)) })),
    nations: report.nations.filter((nation) => may(nation.name)),
  }
}
