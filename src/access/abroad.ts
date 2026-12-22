import type { Access, PayloadRequest } from 'payload'

import { cartographyOf, playerNames, type CartographyAccount } from '../maps/cartography'
import {
  mayPictureAbroad,
  mayPictureAnyAbroad,
  NO_STANDING,
  standingAbroad,
  type AbroadPhotoRow,
  type AbroadStanding,
} from '../maps/photos'
import { mayAddPhotos } from '../maps/standing'
import type { PackedWorld, WorldTown } from '../maps/world'
import { getWorld } from '../lib/world'

/**
 * Who may set the photos of towns and nations abroad (src/maps/photos.ts →
 * mayPictureAbroad): staff and the world rank any; anyone else, whatever
 * their rank, those of the town abroad they live in, under their Java
 * name or their Bedrock one, and of its nation, as the Rulercraft map lists
 * the residents.
 *
 * Where someone lives is read from the world as the server already holds
 * it: the shared keeper (src/lib/world.ts → getWorld), the same parse of the
 * marker file the world's routes and pages use, rebuilt only when the file
 * is new; while the map is down, the world as last saved
 * (src/lib/snapshot.ts). It's read only when an actual change needs it,
 * from someone neither staff nor of the world rank with such a name, and
 * once per request; never when Payload works out what an account may
 * do (on every signed-in visit to /session), so that costs nothing more.
 */

type AbroadUser = CartographyAccount & { id?: number }

const STANDING_KEY = 'abroadStanding'

const isPacked = (value: unknown): value is PackedWorld =>
  Boolean(value) && Array.isArray((value as PackedWorld).towns) && Array.isArray((value as PackedWorld).nations)

type Residents = Pick<WorldTown, 'id' | 'nation' | 'people'>

/** Every town on the map with its residents, as this server reads the world: the map's, else as last saved; null when neither can be had. */
async function townsFor(req: PayloadRequest): Promise<Residents[] | null> {
  const live = await getWorld()
  if (live) return live.towns
  try {
    const saved = await req.payload.findGlobal({ slug: 'map-snapshot', depth: 0, select: { world: true }, req })
    // Only who lives where: the claims stay packed.
    return isPacked(saved.world) ? saved.world.towns.map(({ id, nation, people }) => ({ id, nation, people: people ?? [] })) : null
  } catch {
    return null
  }
}

/** Azania's own towns by Towny id: they're no town abroad. */
async function ourTowns(req: PayloadRequest): Promise<Set<string>> {
  const { docs } = await req.payload.find({
    collection: 'towns',
    where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
    select: { townyId: true },
    limit: 0,
    depth: 0,
    pagination: false,
    req,
  })
  return new Set(docs.map((town) => town.townyId).filter((id): id is string => Boolean(id)))
}

/** Where the signed-in person lives abroad, read once per request; nowhere without a name to look for, and nothing read then. */
export async function standingFor(req: PayloadRequest): Promise<AbroadStanding> {
  const names = playerNames(req.user as AbroadUser)
  if (names.length === 0) return NO_STANDING
  const cached = req.context[STANDING_KEY] as Promise<AbroadStanding> | undefined
  if (cached) return cached
  const promise = (async () => {
    const [towns, ours] = await Promise.all([townsFor(req), ourTowns(req)])
    if (!towns) return NO_STANDING
    return standingAbroad(names, towns.filter((town) => !town.id || !ours.has(town.id)))
  })()
  req.context[STANDING_KEY] = promise
  return promise
}

/** Whether the signed-in person may set the photos of this town or nation abroad. Staff and the world rank need no reading of the world. */
export async function mayPictureAbroadFor(req: PayloadRequest, row: AbroadPhotoRow): Promise<boolean> {
  if (!req.user) return false
  const rank = cartographyOf(req.user as AbroadUser)
  if (rank === 'world') return true
  if (!mayAddPhotos(req.user as AbroadUser)) return false
  return mayPictureAbroad(rank, await standingFor(req), row)
}

/** Whether they may set any photos abroad at all, and so send photos (src/collections/Media.ts). */
export async function mayPictureAnyAbroadFor(req: PayloadRequest): Promise<boolean> {
  if (!req.user) return false
  const rank = cartographyOf(req.user as AbroadUser)
  if (rank === 'world') return true
  if (!mayAddPhotos(req.user as AbroadUser)) return false
  return mayPictureAnyAbroad(rank, await standingFor(req))
}

/**
 * Abroad photos (src/collections/maps/AbroadPhotos.ts): who may try at all,
 * without reading the world: staff and the world rank, and anyone with a
 * name to live somewhere by. Payload asks this whenever it works
 * out what an account may do, so it stays this cheap; which town or nation
 * they may change is the collection's hooks' to say, row by row.
 */
export const tryPictureAbroad: Access = ({ req }) => {
  const user = req.user as AbroadUser
  if (!user) return false
  return cartographyOf(user) === 'world' || (mayAddPhotos(user) && playerNames(user).length > 0)
}
