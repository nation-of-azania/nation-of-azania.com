import type { MapPlace } from '../maps/data'
import type { Point } from '../maps/geo'
import { isAt, NEAR_OUTLINE, NEAR_PIN } from '../maps/reviews'
import type { PlaceCategory } from '../maps/registry'

/**
 * Azeegle Pass: a passport of places. Whoever has an account and a player
 * may stamp it at any place on Azeegle Maps, by standing there in the game
 * and pressing (src/lib/pass.ts looks at the live map as they do). A stamp
 * keeps the place and the day, never the time, and nothing is kept without
 * the press. A pass is its holder's alone until they show it.
 *
 * What a stamp looks like follows from what it's of: its shape from the
 * place's kind, its ink from the town. The parts here are shared by the
 * browser and the server. Pure; tested by `pnpm test:pass`.
 */

/** People's homes have no stamp. */
export const isStampable = (category: PlaceCategory): boolean => category !== 'residence'

export type Stamp = {
  id: number
  /** The place on the map; null once it's gone from there. The stamp stays. */
  place: number | null
  /** The place as it was on the day: its name, its kind and its town, in none for null. */
  name: string
  category: PlaceCategory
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
}

export const PASS_PATH = '/pass'
export const PASS_ACT_PATH = '/pass/stamps'
export const passHref = (player: string): string => `${PASS_PATH}/${encodeURIComponent(player)}`

export type PassAct = 'stamp' | 'remove' | 'show' | 'hide'
export const PASS_ACTS: readonly PassAct[] = ['stamp', 'remove', 'show', 'hide']

/**
 * What /pass/stamps answers. GET: `pass`. POST { act, … }: 'stamp' { place,
 * day } gives `stamp`, the one they already had if they'd been, `had` then;
 * 'remove' { stamp }, 'show' and 'hide' give `pass`. Refused, it's
 * { message, away? }: `away` when the map doesn't see them there.
 */
export type PassAnswer = { pass?: Pass; stamp?: Stamp; had?: boolean }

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
