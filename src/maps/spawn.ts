import { partAt, type ClaimPart, type OutpostSpawn } from './claims'
import type { Outline, Point } from './geo'
import type { WorldKind } from './world'

/**
 * How a player gets somewhere on Azania Maps. Players have no `/tp`;
 * what they have is `/t spawn <town>`, which works for anyone at a town
 * whose spawn is public (Towny's "Public Teleport") and for the town's
 * own residents otherwise, and `/t outpost <n>`, which takes a town's
 * residents to its outposts. So a spot is given as a town's spawn and the
 * walk from it: "/t spawn GirlieTown, then 40 blocks north-east". A spot
 * in a town's claims is reached from that town's own spawn, the nearest
 * town's otherwise. Pure functions, shared by the Map block's survey line
 * and the live map's panels.
 */

/** What the route needs of a town: its name as Towny spells it, its home block, whether its spawn is public. */
export type SpawnTown = {
  name: string
  home: Point | null
  publicSpawn: boolean | null
  /** A server site (a quarry, a treasure ship) is nobody's spawn, and nor is a trading outpost or a landmark. */
  kind?: WorldKind
  /**
   * Its claims told apart (src/maps/claims.ts → claimParts), and its
   * outposts' spawns in Towny's order, where the caller has them: a spot
   * in the town itself is reached from its home block, and a spot in one
   * of its outposts from that outpost's spawn. Without them a town is
   * only its home block.
   */
  claims?: Outline[]
  parts?: ClaimPart[]
  outposts?: OutpostSpawn[]
}

export type Compass = 'north' | 'north-east' | 'east' | 'south-east' | 'south' | 'south-west' | 'west' | 'north-west'

/** One of a town's outposts, as `/t outpost` knows it: Towny's number for it, and its name when the town gave it one. */
export type SpawnOutpost = { number: number; name: string | null }

export type SpawnRoute<T extends SpawnTown = SpawnTown> = {
  /** The town whose spawn to use. */
  town: T
  /** When the way there starts at one of the town's outposts (`/t outpost`), which; null for the town's own spawn. */
  outpost: SpawnOutpost | null
  /** "/t spawn GirlieTown", or "/t outpost 1", as a player types it. */
  command: string
  /** Blocks from the spawn to the spot, rounded as a person would say it; 0 when it is the spot. */
  distance: number
  direction: Compass | null
  /** "then 40 blocks north-east"; null when the spot is the spawn itself. */
  then: string | null
  /**
   * Whether anyone may use the spawn, or only the town's residents (null:
   * the map didn't say). An outpost's spawn is always its residents' alone.
   */
  publicSpawn: boolean | null
}

/** Within this many blocks of the spawn, a spot is "at the spawn". */
const AT_SPAWN = 8

/** "/t spawn GirlieTown": the command, with the name exactly as Towny has it. */
export const spawnCommand = (town: Pick<SpawnTown, 'name'>): string => `/t spawn ${town.name}`

/** "/t outpost 1": by Towny's number, which every outpost has, named or not. */
export const outpostCommand = (outpost: Pick<SpawnOutpost, 'number'>): string => `/t outpost ${outpost.number}`

/** The compass point from `from` to `to`: x grows east, z grows south. */
export function compassFrom(from: Point, to: Point): Compass | null {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  if (Math.hypot(dx, dz) < 1e-9) return null
  // Bearing clockwise from north, in eighths of a turn.
  const bearing = (Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2)
  const points: Compass[] = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
  return points[Math.round(bearing / (Math.PI / 4)) % 8]
}

/** A distance as a person would say it: to the block up close, to 5, 10 or 50 blocks further out. */
export function roundDistance(blocks: number): number {
  if (blocks < 20) return Math.round(blocks)
  if (blocks < 100) return Math.round(blocks / 5) * 5
  if (blocks < 1000) return Math.round(blocks / 10) * 10
  return Math.round(blocks / 50) * 50
}

/** "then 40 blocks north-east", or null for a spot at the spawn. */
export function thenWalk(distance: number, direction: Compass | null): string | null {
  if (distance === 0 || !direction) return null
  return `then ${distance.toLocaleString('en-GB')} block${distance === 1 ? '' : 's'} ${direction}`
}

/** Where a way there starts: a town's home block, or one of its outposts' spawns. */
type Start<T extends SpawnTown> = { town: T; at: Point; outpost: SpawnOutpost | null }

const blocksBetween = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1])

/**
 * The spawn of the town whose claims hold a spot: its home block for a
 * spot in the town itself, the outpost's spawn for a spot in one of its
 * outposts (the nearer, where two share the outpost). None for a spot in
 * no players' town, or in claims detached from both the town and its
 * outposts, which have no spawn of their own; nor for a town the caller
 * gave no claims.
 */
function ownSpawn<T extends SpawnTown>(point: Point, towns: T[]): Start<T> | null {
  let found: Start<T> | null = null
  for (const town of towns) {
    if ((town.kind ?? 'town') !== 'town' || !town.claims?.length || !town.parts?.length) continue
    const part = partAt(town.parts, town.claims, point)
    let start: Start<T> | null = null
    if (part?.role === 'main' && town.home) start = { town, at: town.home, outpost: null }
    if (part?.role === 'outpost') {
      // Towny numbers a town's outposts in its order, from 1; the map's names are only names.
      const spawn = [...part.spawns].sort((a, b) => blocksBetween(point, a.at) - blocksBetween(point, b.at))[0]
      const index = spawn ? (town.outposts ?? []).findIndex((each) => each.at[0] === spawn.at[0] && each.at[1] === spawn.at[1]) : -1
      if (index >= 0) start = { town, at: spawn.at, outpost: { number: index + 1, name: spawn.name } }
    }
    // Claims never overlap; should a stale reading make them, the nearer spawn.
    if (start && (!found || blocksBetween(point, start.at) < blocksBetween(point, found.at))) found = start
  }
  return found
}

/**
 * The route to a spot. A spot in a town's claims is reached from that
 * town's own spawn, its home block or, in an outpost, the outpost's spawn,
 * whenever no other spawn is nearer, whether or not anyone else may use
 * it: the route says when it is private. Anywhere else (the wild, claims
 * detached from their town, a site), it is the nearest town's spawn, with
 * a public one, which anyone can use, preferred over a nearer private one
 * within reason (twice the distance, or 500 blocks more); when the nearest
 * usable spawn is private all the same, the caller says so. A town whose
 * spawn the map doesn't describe counts as public. Server sites (quarries,
 * treasure ships) have no residents, so no spawn worth giving; nor do the
 * server's trading outposts and landmarks, which are no towns.
 */
export function spawnRoute<T extends SpawnTown>(point: Point, towns: T[]): SpawnRoute<T> | null {
  const reach = (at: Point) => blocksBetween(point, at)
  const placed = towns
    .filter((town): town is T & { home: Point } => town.home !== null && (town.kind ?? 'town') === 'town')
    .sort((a, b) => reach(a.home) - reach(b.home))
  let start: Start<T> | null = null
  if (placed.length > 0) {
    const nearest = placed[0]
    const open = placed.find((town) => town.publicSpawn !== false)
    const chosen =
      nearest.publicSpawn === false &&
      open &&
      reach(open.home) <= Math.max(reach(nearest.home) * 2, reach(nearest.home) + 500)
        ? open
        : nearest
    start = { town: chosen, at: chosen.home, outpost: null }
  }
  // The spot's own town, unless the spawn above is nearer still.
  const own = ownSpawn(point, towns)
  if (own && (!start || reach(own.at) <= reach(start.at))) start = own
  return start ? routeVia(start, point) : null
}

/** The route from one town's spawn: the town itself, when the Map block shows it. */
export function routeFrom<T extends SpawnTown>(town: T, point: Point): SpawnRoute<T> {
  return routeVia({ town, at: town.home ?? point, outpost: null }, point)
}

function routeVia<T extends SpawnTown>({ town, at, outpost }: Start<T>, point: Point): SpawnRoute<T> {
  const raw = blocksBetween(point, at)
  const distance = raw <= AT_SPAWN ? 0 : roundDistance(raw)
  const direction = distance ? compassFrom(at, point) : null
  return {
    town,
    outpost,
    command: outpost ? outpostCommand(outpost) : spawnCommand(town),
    distance,
    direction,
    then: thenWalk(distance, direction),
    publicSpawn: outpost ? false : town.publicSpawn,
  }
}
