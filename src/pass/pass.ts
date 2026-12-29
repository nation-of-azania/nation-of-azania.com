import type { MapPlace } from '../maps/data'
import type { Point } from '../maps/geo'
import { isAt, NEAR_OUTLINE, NEAR_PIN, type MyReview, type StayBegun } from '../maps/reviews'
import type { PlaceCategory } from '../maps/registry'
import { eventEnd } from '../maps/time'

/**
 * Azeegle Pass: a passport of places. Whoever has an account and a player
 * may stamp it at any place on Azeegle Maps, by standing there in the game
 * and pressing (src/lib/pass.ts looks at the live map as they do). A stamp
 * keeps the place and the day, never the time, and nothing is kept without
 * the press. A pass is its holder's alone until they show it.
 *
 * An event has a stamp of its own, to be had only there and only while it's
 * on. And the press at a place begins a visit: whoever stays a minute more
 * may review it (src/maps/reviews.ts), so there's one "I'm here" for both.
 *
 * What a stamp looks like follows from what it's of: its shape from the
 * place's kind, its ink from the town. The parts here are shared by the
 * browser and the server. Pure; tested by `pnpm test:pass`.
 */

/** People's homes have no stamp. */
export const isStampable = (category: PlaceCategory): boolean => category !== 'residence'

/** What a stamp is of: a kind of place, or an event. */
export type StampKind = PlaceCategory | 'event'

export type Stamp = {
  id: number
  /** The place on the map; null for an event's, and once it's gone from there. The stamp stays. */
  place: number | null
  /** The event; null for a place's, and once it's gone. */
  event: number | null
  /** The place or the event as it was on the day: its name, its kind and its town, in none for null. */
  name: string
  category: StampKind
  town: string | null
  /** The day, "2026-12-29". */
  on: string
  /** Nobody had stamped here before. */
  first: boolean
}

/** A stamp in a pass that's shown: the month and no closer, as reviews have it (src/maps/reviews.ts). */
export type ShownStamp = Omit<Stamp, 'on'> & { month: string }

export type Pass = {
  /** The player it's in the name of; null for an account that has none yet, which can't stamp. */
  player: string | null
  /** Whether anyone may see it, at passHref(player). */
  shown: boolean
  /** In the order they were made. */
  stamps: Stamp[]
  /** What they've made of the places, for their own eyes: the stars they gave, or until when (in ms) they may still write a review. */
  reviews: { place: number; stars: number | null; until: number | null }[]
}

export const PASS_PATH = '/pass'
export const PASS_ACT_PATH = '/pass/stamps'
export const passHref = (player: string): string => `${PASS_PATH}/${encodeURIComponent(player)}`

export type PassAct = 'stamp' | 'remove' | 'show' | 'hide'
export const PASS_ACTS: readonly PassAct[] = ['stamp', 'remove', 'show', 'hide']

/**
 * What /pass/stamps answers. GET: `pass`. POST { act, … }: 'stamp' { place
 * or event, day } gives `stamp`, the one they already had if they'd been,
 * `had` then. At a place they may review it also gives `mine`, what they have
 * of a review there, and, if they haven't checked in or written yet, `stay`:
 * the minute has begun, and its token goes to /maps/reviews when it's up.
 * 'remove' { stamp }, 'show' and 'hide' give `pass`. Refused, it's
 * { message, away? }: `away` when the map doesn't see them there.
 */
export type PassAnswer = { pass?: Pass; stamp?: Stamp; had?: boolean; mine?: MyReview; stay?: StayBegun }

// ── Events ───────────────────────────────────────────────────────────────────

/** How long before an event begins its stamp comes out, and how long after it ends it's put away. */
export const EVENT_MARGIN_MS = 30 * 60_000
/** How far from an event's point still counts as there, in blocks: people don't stand on it. */
export const EVENT_REACH = 60

export type StampTime = 'before' | 'open' | 'over'
/** Whether an event's stamp is out now, by when it is (src/maps/time.ts → eventEnd for one without an end). */
export function eventStampTime(event: { startsAt: string; endsAt: string | null }, now: number): StampTime {
  if (now < Date.parse(event.startsAt) - EVENT_MARGIN_MS) return 'before'
  return now <= eventEnd(event) + EVENT_MARGIN_MS ? 'open' : 'over'
}

/** Whether someone at `at` is at the event: near its point, or anywhere at the place that holds it. */
export const isAtEvent = (event: { point: Point }, place: { point: Point; outline: Point[] | null } | null, at: Point): boolean =>
  Math.hypot(at[0] - event.point[0], at[1] - event.point[1]) <= EVENT_REACH || (place !== null && isAt(place, at))

/** How far they still have to go to be at it, as blocksTo says it of a place. */
export const blocksToEvent = (event: { point: Point }, place: { point: Point; outline: Point[] | null } | null, at: Point): number =>
  isAtEvent(event, place, at) ? 0 : Math.max(1, Math.min(Math.ceil(Math.hypot(at[0] - event.point[0], at[1] - event.point[1]) - EVENT_REACH), place ? blocksTo(place, at) : Infinity))

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The day it is for them: what their browser says, if it's that day somewhere on Earth; otherwise the server's own. */
export function dayOf(said: unknown, now: number): string {
  const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString().slice(0, 10)
  return typeof said === 'string' && DAY.test(said) && said >= at(-12) && said <= at(14) ? said : at(0)
}

/** Numbered by their order in this pass: the stamps' own numbers run on across everyone's, and would tell the day by the ones around them. */
export const showStamps = (stamps: Stamp[]): ShownStamp[] => stamps.map(({ on, ...stamp }, index) => ({ ...stamp, id: index + 1, month: on.slice(0, 7) }))

/** Places that belong together, and how many of them are in the pass. */
export type StampSet = {
  key: string
  name: string
  kind: 'town' | 'stargates'
  /** The places, by id, in the map's order. */
  places: number[]
  stamped: number[]
}

/**
 * The sets there are now: one for each of Azania's towns with a place to
 * stamp, and the stargates everywhere. Counted by what's on the map today,
 * so a place that's gone leaves no gap that can't be filled, and a new one
 * opens a full set again. A place still under construction isn't missing
 * from a set until it's finished, and counts for those who stamped it.
 */
export function setsOf(places: Pick<MapPlace, 'id' | 'category' | 'town' | 'underConstruction'>[], towns: { id: number; name: string }[], stamps: readonly Pick<Stamp, 'place'>[]): StampSet[] {
  const have = new Set(stamps.map(({ place }) => place))
  const open = places.filter(({ id, category, underConstruction }) => isStampable(category) && (!underConstruction || have.has(id)))
  const set = (key: string, name: string, kind: StampSet['kind'], of: typeof open): StampSet[] =>
    of.length ? [{ key, name, kind, places: of.map(({ id }) => id), stamped: of.flatMap(({ id }) => (have.has(id) ? [id] : [])) }] : []
  return [
    ...towns.flatMap(({ id, name }) => set(`town-${id}`, name.replace(/_/g, ' '), 'town', open.filter(({ town }) => town === id))),
    ...set('stargates', 'Stargates', 'stargates', open.filter(({ category }) => category === 'stargate')),
  ]
}

/** What a page about the pass needs of a place: enough to draw its stamp and to count the sets. */
export type PassPlace = { id: number; name: string; category: PlaceCategory; /** Azania's town, by id. */ town: number | null; /** Its town's name, in Azania or abroad. */ townName: string | null; underConstruction: boolean }

/**
 * How far someone at `at` still has to go before the map would see them at
 * the place (src/maps/reviews.ts → isAt), in whole blocks; 0 when they're
 * there. Only to tell them: the server looks for itself when they press.
 */
const toSegment = ([x, z]: Point, [ax, az]: Point, [bx, bz]: Point): number => {
  const [dx, dz] = [bx - ax, bz - az]
  const along = dx || dz ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))) : 0
  return Math.hypot(x - ax - along * dx, z - az - along * dz)
}

export function blocksTo(place: { point: Point; outline: Point[] | null }, at: Point): number {
  if (isAt(place, at)) return 0
  const ring = place.outline
  if (!ring || ring.length < 3) return Math.max(1, Math.ceil(Math.hypot(at[0] - place.point[0], at[1] - place.point[1]) - NEAR_PIN))
  const nearest = Math.min(...ring.map((point, index) => toSegment(at, point, ring[(index + 1) % ring.length])))
  return Math.max(1, Math.ceil(nearest - NEAR_OUTLINE))
}
