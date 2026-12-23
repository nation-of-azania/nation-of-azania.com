import { getCache } from '@vercel/functions'
import type { Payload } from 'payload'

import { fightOf, type Fight } from '../govsec/company'
import { EMPTY_DAY, countsOf, isDayRecord, mergeRecords, withReading, type DaySightings } from '../govsec/record'
import { REPORT_VERSION, dayTownsOf, reportOf, type DayTowns, type RecordedDay, type Report } from '../govsec/report'
import type { Relation } from '../maps/data'
import type { LivePlayer } from '../maps/players'
import { dayOf, slotOf } from '../maps/slots'
import { getWorld } from './world'

/**
 * Azeegle GovSec's record and report, kept by the watch (src/lib/watch.ts)
 * at next to no cost: the positions come with the reading of the live feed
 * the watch makes anyway for who's online (src/lib/presence.ts), wait in
 * Vercel's runtime cache as presence does, and go to the database on a run
 * that has it awake already. There the report (src/govsec/report.ts) is
 * worked out, at most every three hours, and saved whole, so that a page
 * of GovSec's is one query and never a count.
 *
 * Positions are kept RAW_DAYS, by the chunk; then only how often each
 * player was seen that day, which goes too after KEPT_DAYS. Who may read
 * any of it: src/access/govsec.ts.
 */

const RAW_DAYS = 30
const KEPT_DAYS = 180
/** How far back Maps' record of who was online (src/lib/presence.ts) counts: long enough to be sure, short enough to be how they play now. */
const ONLINE_DAYS = 42
const REPORT_EVERY_MS = 3 * 60 * 60 * 1000 - 60_000
const KEY = (day: string) => `govsec:sightings:${day}`
const DAYS_KEY = 'govsec:sightings:days'
const TTL_S = 4 * 24 * 60 * 60
const DAY = 86_400_000

const cachedDays = async (): Promise<string[]> => {
  const days = await getCache().get(DAYS_KEY)
  return Array.isArray(days) ? days.filter((day): day is string => typeof day === 'string') : []
}

/** Notes where everyone the map shows is, in the cache's record of the day. */
export async function noteSightings(now: number, players: LivePlayer[]): Promise<void> {
  const day = dayOf(now)
  try {
    const cache = getCache()
    const kept = await cache.get(KEY(day))
    await cache.set(KEY(day), withReading(isDayRecord(kept) ? kept : EMPTY_DAY, players, slotOf(now)), { ttl: TTL_S, name: 'GovSec sightings' })
    const days = await cachedDays()
    if (!days.includes(day)) await cache.set(DAYS_KEY, [...days, day].slice(-4), { ttl: TTL_S })
  } catch {
    // This reading is missing from the record, nothing worse.
  }
}

type Row = { id: number; day: string; read?: string | null; sightings?: unknown; counts?: unknown; towns?: unknown }

/** Adds the cache's days to the database's and forgets them. */
async function flushSightings(payload: Payload): Promise<void> {
  const cache = getCache()
  const days = await cachedDays().catch(() => [])
  const flushed: string[] = []
  for (const day of days) {
    const kept = await cache.get(KEY(day)).catch(() => null)
    if (!isDayRecord(kept)) continue
    const { docs } = await payload.find({ collection: 'govsec-days', where: { day: { equals: day } }, limit: 1, depth: 0, select: { read: true, sightings: true } })
    const stored = docs[0]
    const data = mergeRecords({ read: stored?.read ?? '', sightings: (stored?.sightings ?? {}) as DaySightings }, kept)
    if (stored) await payload.update({ collection: 'govsec-days', id: stored.id, data, depth: 0, select: { day: true } })
    else await payload.create({ collection: 'govsec-days', data: { day, ...data }, depth: 0, select: { day: true } })
    flushed.push(day)
  }
  for (const day of flushed) await cache.delete(KEY(day)).catch(() => {})
  if (flushed.length) await cache.set(DAYS_KEY, days.filter((day) => !flushed.includes(day)), { ttl: TTL_S }).catch(() => {})
}

/** Lets go of positions past RAW_DAYS, keeping how often each was seen, and of days past KEPT_DAYS altogether. */
async function letGo(payload: Payload, now: number): Promise<void> {
  await payload.delete({ collection: 'govsec-days', where: { day: { less_than: dayOf(now - KEPT_DAYS * DAY) } }, depth: 0 })
  const { docs } = await payload.find({
    collection: 'govsec-days',
    where: { and: [{ day: { less_than: dayOf(now - RAW_DAYS * DAY) } }, { counts: { exists: false } }] },
    limit: 7,
    depth: 0,
    select: { sightings: true },
  })
  for (const row of docs as unknown as Row[]) {
    await payload.update({ collection: 'govsec-days', id: row.id, data: { counts: countsOf((row.sightings ?? {}) as DaySightings), sightings: null }, depth: 0, select: { day: true } })
  }
}

const FIGHTS_KEY = 'govsec:fights'

/**
 * The battles on record, each with only who fought when on which side: kept
 * in the cache by the row's last change, since the rows themselves are far
 * too much to read whole for every report.
 */
async function recentFights(payload: Payload, now: number): Promise<Fight[]> {
  const cache = getCache()
  type Kept = Record<string, { changed: string; fight: Fight | null }>
  const kept = ((await cache.get(FIGHTS_KEY).catch(() => null)) ?? {}) as Kept
  const { docs: rows } = await payload.find({
    collection: 'battles',
    where: { startedAt: { greater_than: new Date(now - ONLINE_DAYS * DAY).toISOString() } },
    pagination: false,
    depth: 0,
    select: { updatedAt: true },
  })
  const current: Kept = Object.fromEntries(rows.filter((row) => kept[row.id]?.changed === row.updatedAt).map((row) => [row.id, kept[row.id]]))
  const changed = rows.filter((row) => !current[row.id])
  if (changed.length) {
    const { docs } = await payload.find({
      collection: 'battles',
      where: { id: { in: changed.map((row) => row.id) } },
      pagination: false,
      depth: 0,
      select: { startedAt: true, town: true, attacker: true, defender: true, banner: true, fighters: true, updatedAt: true },
    })
    for (const row of docs) current[row.id] = { changed: row.updatedAt, fight: fightOf(row) }
    await cache.set(FIGHTS_KEY, current, { ttl: 7 * 24 * 60 * 60, name: 'GovSec fights' }).catch(() => {})
  }
  return Object.values(current).flatMap(({ fight }) => fight ?? [])
}

/** GovSec's part of a run that has the database awake: the record saved, and every three hours what's past keeping let go and the report worked out. */
export async function workGovSec(payload: Payload, now = Date.now()): Promise<void> {
  await flushSightings(payload)
  const last = await payload.findGlobal({ slug: 'govsec', depth: 0, select: { madeAt: true, report: true } })
  // A report of another shape can't be shown (savedReport), and one from before gathering places were told is half of one: neither puts the next off.
  const saved = last.report as Report | null | undefined
  const usable = saved?.version === REPORT_VERSION && Boolean(saved.gatherings)
  if (usable && last.madeAt && now - Date.parse(last.madeAt) < REPORT_EVERY_MS) return
  await letGo(payload, now)
  const world = await getWorld()
  if (!world) return

  // The towns as today's first report has them, to hold later days against.
  const today = dayOf(now)
  const { docs: current } = await payload.find({ collection: 'govsec-days', where: { and: [{ day: { equals: today } }, { towns: { exists: false } }] }, limit: 1, depth: 0, select: { day: true } })
  if (current[0]) await payload.update({ collection: 'govsec-days', id: current[0].id, data: { towns: dayTownsOf(world) }, depth: 0, select: { day: true } })

  const all = { pagination: false, depth: 0 } as const
  const [{ docs: days }, { docs: online }, { docs: census }, { docs: ours }, settings, fights] = await Promise.all([
    payload.find({ collection: 'govsec-days', ...all, select: { day: true, read: true, sightings: true, counts: true } }),
    payload.find({ collection: 'presence-days', where: { day: { greater_than_equal: dayOf(now - ONLINE_DAYS * DAY) } }, ...all, select: { day: true, slots: true } }),
    payload.find({ collection: 'govsec-days', where: { day: { in: [dayOf(now - DAY), dayOf(now - 7 * DAY)] } }, ...all, select: { day: true, towns: true } }),
    payload.find({ collection: 'towns', where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] }, ...all, select: { name: true, townyId: true } }),
    payload.findGlobal({ slug: 'azania-maps', depth: 0 }),
    recentFights(payload, now),
  ])
  // Without knowing which towns are Azania's, its residents would be taken for players abroad: no report is better.
  if (!ours.length) return
  const report = reportOf({
    now,
    days: (days as unknown as Row[]).map((row): RecordedDay => ({
      day: row.day,
      read: row.read ?? '',
      sightings: (row.sightings ?? null) as DaySightings | null,
      counts: (row.counts ?? null) as Record<string, number> | null,
    })),
    online: online.map(({ day, slots }) => ({ day, slots: (slots ?? null) as Record<string, string> | null })),
    fights,
    towns: (census as unknown as Row[]).filter((row) => row.towns).map((row) => ({ day: row.day, towns: row.towns as DayTowns })),
    world,
    ours,
    relations: (settings.relations ?? []) as Relation[],
  })
  await payload.updateGlobal({ slug: 'govsec', data: { report, madeAt: new Date(now).toISOString() }, depth: 0, select: { madeAt: true } })
}

/** The report as last worked out, whole: only for a caller that has checked the reader's clearance (src/lib/govsecReader.ts). */
export async function savedReport(payload: Payload): Promise<Report | null> {
  const { report } = await payload.findGlobal({ slug: 'govsec', depth: 0, select: { report: true } })
  const saved = (report ?? null) as Report | null
  // One made before the report last changed shape is as good as none: the next run makes another.
  return saved?.version === REPORT_VERSION ? saved : null
}
