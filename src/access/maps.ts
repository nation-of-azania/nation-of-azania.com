import type { Access, FieldAccess, PayloadRequest, Where } from 'payload'

import {
  cartographyOf,
  isStaff,
  mayDescribe,
  mayDraw,
  mayDrawIn,
  mayorTowns,
  mayPictureNation,
  ownTowns,
  playerNames,
  type Cartography,
  type CartographyAccount,
  type ResidentTown,
} from '../maps/cartography'

import { actingNames, mayAddPhotos } from '../maps/standing'

import { hasRole, isEditorOrAdmin, type Role } from './index'
import { getScope, NOTHING } from './scope'

/**
 * Who may draw on Azania Maps. Places, roads and events belong to the town
 * whose claims hold them (none, between towns or abroad), and each account
 * has a cartography rank (src/maps/cartography.ts), set by admins under
 * Users → Azania Maps:
 *  - none: looks only;
 *  - town: inside their own towns: those they are mayor of, and those they
 *    live in under their Java name or their Bedrock one;
 *  - nation: inside any of Azania's towns;
 *  - world: anywhere, between towns, abroad and outside every town;
 *  - a mayor always draws in their own towns, and staff (editors, admins)
 *    anywhere.
 * And without any rank, any player adds in the town they live in, wherever
 * in the world it is, by the rules in src/maps/standing.ts.
 * Map views, the highlights drawn for articles, belong to whoever drew them
 * and are for people who write articles.
 */
export type MapRights = {
  rank: Cartography
  /** Anywhere on the map: the world rank, and staff. */
  anywhere: boolean
  /** Any of Azania's towns: the nation rank and up. */
  nation: boolean
  /** Their own towns, by id: mayorships, and from the town rank up the towns they live in (once looked up). */
  towns: number[]
}

type MapUser = CartographyAccount & { id?: number }

/**
 * Someone's rights from their account alone: their rank and mayorships.
 * The towns they live in need the towns' residents; mapRightsFor adds them.
 */
export function getMapRights(user: unknown, residentsOf: ResidentTown[] = []): MapRights {
  const account = user as MapUser
  const rank = cartographyOf(account)
  return { rank, anywhere: rank === 'world', nation: rank === 'world' || rank === 'nation', towns: ownTowns(account, residentsOf) }
}

const RESIDENTS_KEY = 'azaniaResidents'

/** Azania's towns and their residents, read once per request, only for someone of the town rank with a name to look for. */
async function residentsFor(req: PayloadRequest): Promise<ResidentTown[]> {
  const account = req.user as MapUser
  if (cartographyOf(account) !== 'town' || playerNames(account).length === 0) return []
  const cached = req.context[RESIDENTS_KEY] as Promise<ResidentTown[]> | undefined
  if (cached) return cached
  const promise = req.payload
    .find({
      collection: 'towns',
      where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
      limit: 0,
      depth: 0,
      pagination: false,
      select: { residents: true },
      req,
    })
    .then(({ docs }) =>
      docs.map((town) => ({
        id: town.id,
        residents: Array.isArray(town.residents) ? town.residents.filter((name): name is string => typeof name === 'string') : [],
      })),
    )
  req.context[RESIDENTS_KEY] = promise
  return promise
}

/** Someone's rights in full, the towns they live in included. */
export async function mapRightsFor(req: PayloadRequest): Promise<MapRights> {
  return getMapRights(req.user, await residentsFor(req))
}

/** Whether these rights may draw or change what lies in `town` (null: in none of Azania's towns). */
export const mayDrawInTown = (rights: MapRights, town: number | null): boolean => mayDrawIn(rights.rank, rights.towns, town)

export const canDrawOnMap = (rights: MapRights): boolean => mayDraw(rights.rank, rights.towns)

/**
 * Who may set Azania's stance toward other nations from Azania Maps: admins,
 * and the people they make diplomats (Users → Azania Maps). The stances are
 * also under Settings → Azania Maps, for admins.
 */
export const canSetDiplomacy = (user: unknown): boolean =>
  hasRole(user as { role?: Role | null } | null, 'admin') || Boolean((user as { diplomat?: boolean | null } | null)?.diplomat)

/** Whether someone may draw by where they live, as far as can be told without reading the world: they've a player's name, and aren't kept from the map. */
export const mayStand = (user: unknown): boolean => actingNames(user as MapUser).length > 0

/** Places, roads, events: create if you may draw anywhere at all, or have a name to live somewhere by (the town is checked on save). */
export const createMapFeature: Access = async ({ req }) => mayStand(req.user) || canDrawOnMap(await mapRightsFor(req))

/**
 * Places, roads, events: change what lies where you may draw. What someone
 * may change by where they live depends on the entry and on the world, so
 * for them this is a first word only and the save says the rest
 * (src/collections/maps/shared.ts → placeOnMap).
 */
export const editMapFeature: Access = async ({ req }) => {
  const rights = await mapRightsFor(req)
  if (rights.anywhere || mayStand(req.user)) return true
  if (rights.nation) return { town: { exists: true } }
  if (rights.towns.length) return { town: { in: rights.towns } }
  return false
}

/**
 * Taking one away puts it in the trash, by the same rules as a change (a
 * save that sets `deletedAt`, which is all Payload passes data for); only
 * staff delete for good.
 */
export const removeMapFeature: Access = (args) =>
  (args.data as { deletedAt?: unknown } | undefined)?.deletedAt ? editMapFeature(args) : isEditorOrAdmin(args)

/** What's in the trash is seen by staff, by whoever added it and by whoever took it away; the rest of the map by everyone. */
export const readMapFeature: Access = ({ req }) => {
  if (hasRole(req.user, 'editor', 'admin')) return true
  const shown: Where = { deletedAt: { exists: false } }
  return req.user ? { or: [shown, { createdBy: { equals: req.user.id } }, { deletedBy: { equals: req.user.id } }] as Where[] } : shown
}

/** Photos of a place: those whose photos may go on the map (src/maps/standing.ts → mayAddPhotos). */
export const photographPlace: FieldAccess = ({ req }) => mayAddPhotos(req.user as MapUser)

/**
 * Towns: change one you may draw in (staff and the nation rank any, the
 * town rank and mayors their own). What they may change of it is said
 * field by field: its photos (`photographTown`), its description
 * (`describeTown`), and nothing that Towny says.
 */
export const editTown: Access = async ({ req }) => {
  const rights = await mapRightsFor(req)
  if (rights.nation) return true
  return rights.towns.length ? { id: { in: rights.towns } } : false
}

/**
 * The town a field's access is asked about: by its id on a save, or by the
 * document itself when the admin works out what may be edited, which
 * Payload asks without the id.
 */
const townOf = ({ id, doc }: Parameters<FieldAccess>[0]): number | null => {
  const number = Number(id ?? (doc as { id?: unknown } | undefined)?.id)
  return Number.isInteger(number) ? number : null
}

/** A town's photos: whoever may draw in it. */
export const photographTown: FieldAccess = async (args) => mayDrawInTown(await mapRightsFor(args.req), townOf(args))

/** A town's description: its mayors, and staff. */
export const describeTown: FieldAccess = (args) => {
  const town = townOf(args)
  const account = args.req.user as MapUser
  return town !== null && mayDescribe(isStaff(account), mayorTowns(account), town)
}

/**
 * The photos of Azania itself, at the head of the map's front (Settings →
 * Azania Maps → Photos): staff, and cartographers of the nation rank and
 * up. The rest of the settings stay with the admins (src/globals/AzaniaMaps.ts).
 */
export const pictureNation: Access = ({ req }) => mayPictureNation(cartographyOf(req.user as MapUser))

/** Whether the user may draw map views for articles: staff, cartographers of the nation and up, and anyone who writes somewhere. */
export async function canDrawViews(req: PayloadRequest): Promise<boolean> {
  if (!req.user) return false
  if (getMapRights(req.user).nation) return true
  const scope = await getScope(req)
  return scope.levels.size > 0
}

export const createMapView: Access = ({ req }) => canDrawViews(req)

/** Your own views; staff edit all. */
export const editMapView: Access = ({ req }) => {
  if (hasRole(req.user, 'editor', 'admin')) return true
  if (req.user) return { createdBy: { equals: req.user.id } }
  return NOTHING
}
