import { abroadHomeBounds, openSpawns, type Abroad, type AbroadTown } from './abroad'
import { spoken, townFit, type Added, type MapData, type MapRights, type MapTown } from './data'
import { inOutlines, type Bounds, type Outline, type Point } from './geo'
import { spawnRoute, type SpawnRoute, type SpawnTown } from './spawn'
import { livesIn, rulesIn, type TownPeople } from './standing'
import { abroadHref, townHref, type MapSelection } from './url'

/**
 * The towns behind what's on the map, in any nation: whose town a place, a
 * road or an event is in, and which towns the reader lives in, so what they
 * may do there (./standing.ts) can be said in the browser from what it
 * already holds, Azania's own towns and the world's reading
 * (/maps/world.json). Nothing is asked of the server. Pure; tested by
 * `pnpm test:homes`.
 */

export type TownRef = TownPeople & {
  /** Towny's id, by which the map keeps what's in the town; null for one the map gave none. */
  key: string | null
  /** Azania's own id for it; null abroad. */
  id: number | null
  slug: string
  /** As a reader says it: no underscores. */
  name: string
  href: string
  selection: MapSelection
  claims: Outline[]
  home: Point | null
  /** The town itself, without its outposts: what a look at it frames. */
  fit: Bounds | null
  /** A players' town: nobody lives in a site or one of the server's own places. */
  settled: boolean
}

/** One of Azania's towns. Its people are the world's newer reading of them, where that has come. */
export function refOfOurs(town: MapTown, world: Abroad | null): TownRef {
  const read = town.townyId ? world?.byId.get(town.townyId) : null
  return {
    key: town.townyId,
    id: town.id,
    slug: town.slug,
    name: spoken(town.name),
    href: townHref(town.slug),
    selection: { kind: 'town', slug: town.slug },
    ruler: read ? read.ruler : town.ruler,
    people: read ? read.people : town.names,
    claims: town.claims,
    home: town.home,
    fit: townFit(town),
    settled: town.kind === 'town',
  }
}

export const refOfAbroad = (town: AbroadTown): TownRef => ({
  key: town.id,
  id: null,
  slug: town.slug,
  name: spoken(town.name),
  href: abroadHref(town.slug),
  selection: { kind: 'abroad', slug: town.slug },
  ruler: town.ruler,
  people: town.people,
  claims: town.claims,
  home: town.home,
  fit: abroadHomeBounds(town),
  settled: town.kind === 'town',
})

/**
 * The town something on the map is in. Null when it's in none, or in one
 * that has since fallen; undefined while that can't be told, the world not
 * having come.
 */
export function townOf(entry: Pick<Added, 'townKey'> & { town: number | null }, data: Pick<MapData, 'towns'>, world: Abroad | null): TownRef | null | undefined {
  const ours = data.towns.find((town) => town.id === entry.town || (entry.townKey !== null && town.townyId === entry.townKey))
  if (ours) return refOfOurs(ours, world)
  if (entry.townKey === null) return null
  if (!world) return undefined
  const abroad = world.towns.find((town) => town.id === entry.townKey)
  return abroad ? refOfAbroad(abroad) : null
}

/** Whether something on the map is Azania's own: in one of its towns, or in no town at all, where only its cartographers draw. */
export const isAzanias = (entry: Pick<Added, 'townKey'> & { town: number | null }): boolean => entry.town !== null || entry.townKey === null

/**
 * The way to a spot in a town abroad: from its own spawn, or the nearest
 * anyone may use, wherever on the server that is. Null while the world
 * hasn't come; undefined for a spot that's in none abroad, reached from
 * Azania's own towns as ever.
 */
export function wayAbroad(entry: Pick<Added, 'townKey'> & { town: number | null }, point: Point, world: Abroad | null): SpawnRoute<SpawnTown> | null | undefined {
  if (isAzanias(entry)) return undefined
  if (!world) return null
  const own = world.towns.find((town) => town.id === entry.townKey)
  return spawnRoute<SpawnTown>(point, [...(own ? [own] : []), ...openSpawns(world.reading.towns.filter((town) => town.id !== entry.townKey))])
}

/** This many blocks across, a town is framed whole when something is to be added to it; a larger one, or a chunk or two, is opened at its home. */
const FRAMED = [96, 700] as const

/** Where to look for adding something to a town: near enough to see its buildings. */
export function startIn(town: TownRef): { bounds: Bounds } | { centre: Point; zoom: number; minZoom: true } | null {
  const { fit, home } = town
  const across = fit ? Math.max(fit.maxX - fit.minX, fit.maxZ - fit.minZ) : 0
  if (fit && (!home || (across >= FRAMED[0] && across <= FRAMED[1]))) return { bounds: fit }
  return home ? { centre: home, zoom: across < FRAMED[0] ? 1 : 0, minZoom: true } : null
}

/** The towns the reader lives in or rules, as the game says: Azania's first. None for a visitor, or while the world hasn't said. */
export function homesOf(rights: MapRights, data: Pick<MapData, 'towns'>, world: Abroad | null): TownRef[] {
  if (rights.actsAs.length === 0) return []
  return [...data.towns.map((town) => refOfOurs(town, world)), ...(world?.towns ?? []).filter((town) => town.id !== null).map(refOfAbroad)].filter(
    (town) => town.settled && livesIn(rights.actsAs, town),
  )
}

export const isMayorOf = (rights: MapRights, town: TownRef): boolean => rulesIn(rights.actsAs, town)

/**
 * The ground someone may draw on, for the editor's own check ahead of the
 * server's (src/collections/maps/shared.ts): the claims of the towns their
 * rank gives them, together, and each town they live in by itself, since
 * what a resident adds lies wholly in one town. Null for anywhere.
 */
export function groundsOf(rights: MapRights, data: Pick<MapData, 'towns'>, homes: readonly TownRef[]): Outline[][] | null {
  if (rights.anywhere) return null
  const ranked = data.towns.filter((town) => rights.nation || rights.towns.includes(town.id)).flatMap((town) => town.claims)
  return [...(ranked.length ? [ranked] : []), ...homes.map((town) => town.claims)]
}

/** Whether every point lies in one of these grounds. */
export const withinGrounds = (points: readonly Point[], grounds: readonly Outline[][] | null): boolean =>
  !grounds || points.length === 0 || grounds.some((claims) => points.every((point) => inOutlines(point, claims)))
