import { getCache } from '@vercel/functions'
import type { Payload } from 'payload'

import { readPlayers, type LivePlayer } from '../maps/players'
import { bitsOf, dayOf, packBits, slotOf } from '../maps/slots'
import { DYNMAP_URL, DYNMAP_WORLD } from '../maps/source'

import { USER_AGENT } from './address'

/**
 * Who is online on the Rulercraft server, recorded by the watch every five
 * minutes, for the fighters' usual hours (src/maps/presence.ts reads it).
 *
 * The watch mostly leaves the database asleep (src/lib/quietWatch.ts), so
 * what it sees is gathered in Vercel's runtime cache, one entry a day: for
 * each player online, a bit for each of the day's 288 five-minute slots.
 * A run that goes to the database anyway, which happens at least every six
 * hours and on the first run of a day, adds the cache's days to the
 * database's (Presence, src/collections/maps/PresenceDays.ts) and forgets
 * them. Should the cache lose an entry before then, those hours are missing
 * from the record, nothing worse.
 */

const KEY = (day: string) => `azania-maps:presence:${day}`
const DAYS_KEY = 'azania-maps:presence:days'
const TTL_S = 4 * 24 * 60 * 60
const FETCH_TIMEOUT_MS = 4000
/** A Minecraft name, or a Bedrock one (a dot first). */
const ACCOUNT = /^\.?[A-Za-z0-9_]{1,24}$/

export type DaySlots = Record<string, string>

/** `day` with each of `names` online in `slot`. */
export function withSlot(day: DaySlots, names: string[], slot: number): DaySlots {
  const next = { ...day }
  for (const name of names) {
    const bytes = bitsOf(next[name])
    bytes[slot >> 3] |= 1 << (slot & 7)
    next[name] = packBits(bytes)
  }
  return next
}

/** Two records of one day as one: online in a slot in either. */
export function mergeDays(a: DaySlots, b: DaySlots): DaySlots {
  const next = { ...a }
  for (const [name, packed] of Object.entries(b)) {
    const bytes = bitsOf(next[name])
    const more = bitsOf(packed)
    for (let i = 0; i < bytes.length; i++) bytes[i] |= more[i]
    next[name] = packBits(bytes)
  }
  return next
}

const isDay = (value: unknown): value is DaySlots =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value as object).every((item) => typeof item === 'string')

/** One reading of the map's live feed: everyone online, and those the map shows, with where they are. */
export type Seen = { names: string[]; players: LivePlayer[] }

/** Who is online now, from the map's live feed; null when it doesn't answer. */
export async function onlineNow(): Promise<Seen | null> {
  try {
    const response = await fetch(`${DYNMAP_URL}/up/world/${DYNMAP_WORLD}/${Date.now()}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: 'no-store',
      headers: { 'User-Agent': USER_AGENT },
    })
    if (!response.ok) return null
    // Every player the feed lists, whichever world they're in: online is online. By account, the name as typed (the
    // feed's `name` is the display name, colours and all).
    const body = (await response.json()) as { players?: { account?: unknown }[] }
    const names = (body.players ?? []).map((player) => player.account).filter((name): name is string => typeof name === 'string' && ACCOUNT.test(name))
    return { names: [...new Set(names)], players: readPlayers(body, DYNMAP_WORLD).players }
  } catch {
    return null
  }
}

/** Notes who is online in the cache's record of the day. */
export async function notePresence(now: number, online: string[]): Promise<number | null> {
  const day = dayOf(now)
  try {
    const cache = getCache()
    const kept = await cache.get(KEY(day))
    await cache.set(KEY(day), withSlot(isDay(kept) ? kept : {}, online, slotOf(now)), { ttl: TTL_S, name: 'Azania Maps presence' })
    const days = await cache.get(DAYS_KEY)
    const list = Array.isArray(days) ? days.filter((item): item is string => typeof item === 'string') : []
    if (!list.includes(day)) await cache.set(DAYS_KEY, [...list, day].slice(-4), { ttl: TTL_S })
  } catch {
    return null
  }
  return online.length
}

/** Adds the cache's days to the database's and forgets them; for a run that has the database awake anyway. */
export async function flushPresence(payload: Payload): Promise<string[]> {
  const cache = getCache()
  const days = await cache.get(DAYS_KEY).catch(() => null)
  const list = Array.isArray(days) ? days.filter((item): item is string => typeof item === 'string') : []
  const flushed: string[] = []
  for (const day of list) {
    const kept = await cache.get(KEY(day)).catch(() => null)
    if (!isDay(kept) || Object.keys(kept).length === 0) continue
    const { docs } = await payload.find({ collection: 'presence-days', where: { day: { equals: day } }, limit: 1, depth: 0 })
    const stored = docs[0]
    const slots = mergeDays(isDay(stored?.slots) ? stored.slots : {}, kept)
    const data = { day, slots, players: Object.keys(slots).length }
    if (stored) await payload.update({ collection: 'presence-days', id: stored.id, data, depth: 0, overrideAccess: true })
    else await payload.create({ collection: 'presence-days', data, depth: 0, overrideAccess: true })
    flushed.push(day)
  }
  // Forget what's now in the database; today's record starts again from what's to come.
  for (const day of flushed) await cache.delete(KEY(day)).catch(() => {})
  await cache.set(DAYS_KEY, list.filter((day) => !flushed.includes(day)), { ttl: TTL_S }).catch(() => {})
  return flushed
}
