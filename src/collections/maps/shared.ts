import { APIError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook, type Field, type PayloadRequest } from 'payload'

import { hasRole } from '../../access'
import { mapRightsFor, mayDrawInTown } from '../../access/maps'
import { holding, worldTowns } from '../../access/standing'
import { readWares } from '../../business/rules'
import { remakeBusiness } from '../../lib/remakeBusiness'
import { playerNames } from '../../maps/cartography'
import { inOutlines, isCoordinate, isPoint, samplePath, type Outline, type Point } from '../../maps/geo'
import { actingNames, changeLevel, DAILY_ADDS, DAILY_CHANGES, isOneOf, mayAddIn, mayTakeAway, TRASH_DAYS } from '../../maps/standing'

/** A block position as two number fields, x and z, with an optional height. */
export const pointField = ({
  name,
  label,
  required = false,
  description,
  height = false,
}: {
  name: string
  label?: string
  required?: boolean
  description?: string
  height?: boolean
}): Field => {
  const coordinate = (value: unknown) =>
    value == null ? !required || 'Required.' : isCoordinate(value) || 'A block coordinate on the map.'
  return {
    name,
    label,
    type: 'group',
    admin: { description },
    fields: [
      {
        type: 'row',
        fields: [
          { name: 'x', type: 'number', required, validate: coordinate, admin: { width: height ? '33%' : '50%' } },
          ...(height
            ? [
                {
                  name: 'y',
                  type: 'number' as const,
                  admin: { width: '33%', description: 'Height, for places underground or in the sky.' },
                },
              ]
            : []),
          { name: 'z', type: 'number', required, validate: coordinate, admin: { width: height ? '33%' : '50%' } },
        ],
      },
    ],
  }
}

/** A list of [x, z] points as a JSON field. */
export const pathField = ({
  name,
  label,
  min,
  max = 2000,
  required = false,
  description,
}: {
  name: string
  label?: string
  min: number
  max?: number
  required?: boolean
  description?: string
}): Field => ({
  name,
  label,
  type: 'json',
  required,
  admin: { description },
  validate: (value: unknown) => {
    if (value == null) return !required || 'Required.'
    return (
      (Array.isArray(value) && value.length >= min && value.length <= max && value.every(isPoint)) ||
      `${min} to ${max} points, each [x, z] in blocks.`
    )
  },
})

/**
 * When a save leaves a path out, Payload fills it in from a copy of the
 * document whose arrays within arrays have become objects, [x, z] as
 * { 0: x, 1: z }: refused as no path, or kept so. Made points again, before
 * a save is checked and once more before it's kept.
 */
export const wholePaths =
  (...names: string[]) =>
  <T extends { data?: Record<string, unknown> }>({ data }: T): Record<string, unknown> | undefined => {
    for (const name of names) {
      const path = data?.[name]
      if (data && Array.isArray(path)) {
        data[name] = path.map((point: unknown) => (point && typeof point === 'object' && !Array.isArray(point) ? Object.values(point) : point))
      }
    }
    return data
  }

/** Who drew it and who changed it last; set on save, visible to staff only. */
export const authorshipFields: Field[] = [
  {
    name: 'createdBy',
    type: 'relationship',
    relationTo: 'users',
    access: { read: ({ req }) => hasRole(req.user, 'editor', 'admin'), update: () => false },
    admin: { readOnly: true, position: 'sidebar' },
  },
  {
    name: 'updatedBy',
    type: 'relationship',
    relationTo: 'users',
    access: { read: ({ req }) => hasRole(req.user, 'editor', 'admin'), update: () => false },
    admin: { readOnly: true, position: 'sidebar' },
  },
]

/** The town a feature belongs to, worked out from where it is on save. */
export const townField: Field = {
  name: 'town',
  type: 'relationship',
  relationTo: 'towns',
  index: true,
  admin: {
    readOnly: true,
    position: 'sidebar',
    description: 'Set from where it is: the Azanian town whose claims hold it. Empty between towns.',
  },
}

/**
 * What's kept beside a feature for the rules of src/maps/standing.ts, all of
 * it set by the server as it's saved. `addedBy` is the one thing here that
 * readers see: a player's name in the game, never an account's.
 */
const nobody = { create: () => false, update: () => false }
const staffRead = ({ req }: { req: PayloadRequest }) => hasRole(req.user, 'editor', 'admin')
export const standingFields: Field[] = [
  {
    name: 'addedBy',
    type: 'text',
    label: 'Added by',
    access: nobody,
    admin: { readOnly: true, position: 'sidebar', description: 'The player who added it, as readers see them.' },
  },
  {
    name: 'townKey',
    type: 'text',
    index: true,
    label: 'Town, by Towny’s id',
    access: nobody,
    admin: { readOnly: true, position: 'sidebar', description: 'The town whose claims hold it, in any nation. Set from where it is.' },
  },
  {
    name: 'madeUnder',
    type: 'text',
    label: 'Mayor at the time',
    access: { ...nobody, read: staffRead },
    admin: { readOnly: true, position: 'sidebar', description: 'Who ruled the town when it was added: a mayor after them may take it away, but not rewrite it.' },
  },
  {
    name: 'deletedBy',
    type: 'relationship',
    relationTo: 'users',
    access: { ...nobody, read: staffRead },
    admin: { readOnly: true, position: 'sidebar', condition: (data) => Boolean(data?.deletedAt) },
  },
  {
    name: 'keepInTrash',
    type: 'checkbox',
    defaultValue: false,
    label: 'Kept in the trash',
    access: { ...nobody, read: staffRead },
    admin: { readOnly: true, position: 'sidebar', description: 'Taken away by a mayor who couldn’t have rewritten it: never cleared out.', condition: (data) => Boolean(data?.deletedAt) },
  },
]

type ClaimedTown = { id: number; key: string | null; ruler: string | null; claims: Outline[] }

const TOWNS_KEY = 'azaniaClaimedTowns'

/** Azania's towns and their claims, once per request. */
export async function claimedTowns(req: PayloadRequest): Promise<ClaimedTown[]> {
  const cached = req.context[TOWNS_KEY] as Promise<ClaimedTown[]> | undefined
  if (cached) return cached
  const promise = req.payload
    .find({
      collection: 'towns',
      where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
      limit: 0,
      depth: 0,
      pagination: false,
      select: { claims: true, townyId: true, ruler: true },
      req,
    })
    .then(({ docs }) =>
      docs.map((town) => ({
        id: town.id,
        key: town.townyId ?? null,
        ruler: town.ruler ?? null,
        claims: Array.isArray(town.claims) ? (town.claims as Outline[]) : [],
      })),
    )
  req.context[TOWNS_KEY] = promise
  return promise
}

/** Azania's town whose claims hold every one of the points, if one does. */
export async function townHolding(req: PayloadRequest, points: Point[]): Promise<ClaimedTown | null> {
  if (points.length === 0) return null
  const towns = await claimedTowns(req)
  return towns.find((town) => points.every((point) => inOutlines(point, town.claims))) ?? null
}

/**
 * Flags a save of a road made to share a junction's node with the road
 * being drawn (src/collections/maps/Roads.ts): a point put in where the
 * other road already runs, or a node dragged along, not the drawer's own
 * change to that road, so it is neither checked against their rights nor
 * stamped as theirs.
 */
export const JUNCTIONS = 'azaniaJunctions'

/** Flags the server's own save of something about a feature (whose it is, an undo): nothing about it is checked, moved or stamped. */
export const SERVERS_OWN = 'azeegleServersOwn'

type Doc = Record<string, unknown>
const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : typeof (value as { id?: unknown } | null)?.id === 'number' ? (value as { id: number }).id : null
const textOf = (value: unknown): string | null => (typeof value === 'string' && value ? value : null)
const refuse = (message: string, status = 403) => new APIError(message, status, null, true)

/** The change with everything but `allowed` put back as it was. */
function onlyThese(data: Doc, before: Doc, allowed: readonly string[]): Doc {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, allowed.includes(key) ? value : before[key]]))
}

/** What a place's owner may write of it. */
const OWNERS_WORDS = ['name', 'description', 'hours', 'wares', 'company', 'underConstruction'] as const

const FEATURES = ['places', 'roads', 'events'] as const

/** Someone without a rank adds and changes so much in a day and no more, so one account can't flood the map. */
async function withinTheDay(req: PayloadRequest, adding: boolean): Promise<void> {
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const me = req.user!.id
  const counts = await Promise.all(
    FEATURES.map((collection) =>
      adding
        ? req.payload.count({ collection, where: { and: [{ createdBy: { equals: me } }, { createdAt: { greater_than: since } }] }, trash: true, req })
        : req.payload.countVersions({ collection, where: { and: [{ 'version.updatedBy': { equals: me } }, { createdAt: { greater_than: since } }] }, req }),
    ),
  )
  const done = counts.reduce((sum, { totalDocs }) => sum + totalDocs, 0)
  if (done >= (adding ? DAILY_ADDS : DAILY_CHANGES)) {
    throw refuse(adding ? `That’s ${DAILY_ADDS} additions in a day, the most there is. Come back tomorrow.` : 'That’s a lot of changes for one day. Come back tomorrow.', 429)
  }
}

/** Whether the asker keeps the company that owns a place. */
async function keepsOwnerOf(req: PayloadRequest, place: Doc): Promise<boolean> {
  const company = place.companyOwns === true ? idOf(place.company) : null
  if (company === null || !req.user || req.user.mapBarred) return false
  const found = await req.payload.findByID({ collection: 'companies', id: company, depth: 0, disableErrors: true, overrideAccess: true, req })
  return found?.state === 'registered' && idOf(found.keeper) === req.user.id
}

/**
 * Places a feature on the map as it's saved: finds the town holding it, in
 * any nation, checks that whoever is saving may (by their rank,
 * src/maps/cartography.ts, or by where they live, src/maps/standing.ts), and
 * records who drew it. `geometry` reads the feature's points from the
 * document as it will be (saved values with the change on top), so a
 * partial update is judged on the whole feature. Taking a feature away and
 * putting it back are saves too, of `deletedAt` alone.
 */
export const placeOnMap =
  (geometry: (doc: Record<string, unknown>, req: PayloadRequest) => Promise<Point[]> | Point[]): CollectionBeforeChangeHook =>
  async ({ data: sent, originalDoc, req, operation }) => {
    if (req.context[SERVERS_OWN]) return sent
    const data: Doc = sent
    const before = (originalDoc ?? {}) as Doc
    const flagged = Boolean(req.context[JUNCTIONS])
    const user = flagged ? null : req.user
    // Payload takes a date of making from whoever sends one, and a day's additions are counted by it.
    if (user) data.createdAt = operation === 'create' ? new Date().toISOString() : before.createdAt
    const names = actingNames(user as Parameters<typeof actingNames>[0])
    const rights = user ? await mapRightsFor(req) : null

    /** The town the feature is in now, and what the asker may do about it by where they live. */
    const entry = {
      mine: Boolean(user) && idOf(before.createdBy) === user?.id,
      madeUnder: textOf(before.madeUnder),
      owner: textOf(before.owner),
      ownerOutside: before.ownerOutside === true,
      keepsOwner: false,
    }
    const ranked = operation === 'update' && rights !== null && mayDrawInTown(rights, idOf(before.town))
    const townBefore = async () => {
      const towns = await worldTowns(req)
      if (!towns) throw refuse('The Rulercraft map isn’t answering, so we can’t tell whose town this is. Try again in a few minutes.', 503)
      return towns.find((town) => town.key === before.townKey) ?? null
    }

    if (operation === 'update' && user) {
      const trashed = Boolean(before.deletedAt)
      const trashing = Boolean(data.deletedAt)
      if (trashing && !trashed) {
        const town = ranked || entry.mine ? null : await townBefore()
        if (!ranked && !mayTakeAway(names, town, entry)) throw refuse('Only whoever added this, or the town’s mayor, can take it away.')
        const theirs = ranked || entry.mine || changeLevel(names, town, entry) === 'all'
        return { ...onlyThese(data, before, []), deletedAt: new Date().toISOString(), deletedBy: user.id, keepInTrash: !theirs, updatedBy: user.id }
      }
      if (trashed) {
        if (trashing) throw refuse('This was taken off the map. Put it back first.', 409)
        const mayRestore = ranked || idOf(before.deletedBy) === user.id || (entry.mine && !before.keepInTrash)
        if (!mayRestore) throw refuse('Whoever took this away, or an administrator, can put it back.')
        return { ...onlyThese(data, before, []), deletedAt: null, deletedBy: null, keepInTrash: false, updatedBy: user.id }
      }
      if (!ranked) {
        const town = await townBefore()
        // Asked of the register only when nothing else lets them.
        const level = changeLevel(names, town, entry) ?? changeLevel(names, town, { ...entry, keepsOwner: await keepsOwnerOf(req, before) })
        if (!level) throw refuse('Only whoever added this, and the mayor it was added under, can change it, while they live in the town.')
        await withinTheDay(req, false)
        if (level === 'words') return { ...onlyThese(data, before, OWNERS_WORDS), updatedBy: user.id }
      }
    }

    const doc = { ...before, ...data }
    const points = await geometry(doc, req)
    const town = await townHolding(req, points)
    data.town = town?.id ?? null
    // A node put into another road moves it nowhere: its town abroad stays as it was.
    if (flagged) return data

    const byRank = rights !== null && mayDrawInTown(rights, town?.id ?? null)
    let held: { key: string | null; ruler: string | null } | null = town
    if (user) {
      // Only where the world has to say: in none of Azania's towns, or by where the asker lives.
      const towns = !town || !byRank ? await worldTowns(req) : null
      const abroad = towns ? holding(towns, points) : null
      if (!town) held = abroad ?? (towns ? null : { key: textOf(before.townKey), ruler: textOf(before.madeUnder) })
      if (!byRank && !mayAddIn(names, abroad)) {
        if (!towns && names.length) throw refuse('The Rulercraft map isn’t answering, so we can’t tell whose town this is. Try again in a few minutes.', 503)
        throw refuse(
          rights?.nation
            ? 'You draw inside Azania’s towns, and in your own. This reaches outside their claims.'
            : 'You draw inside your own town’s claims. This reaches outside them.',
        )
      }
      if (operation === 'create') {
        if (!byRank) await withinTheDay(req, true)
        const known = playerNames(user as Parameters<typeof playerNames>[0])
        data.createdBy = user.id
        data.addedBy = known.find((name) => abroad && isOneOf(name, [abroad.ruler ?? '', ...abroad.people])) ?? known[0] ?? null
      }
      data.updatedBy = user.id
    }
    if (operation === 'create' || (held?.key ?? null) !== textOf(before.townKey)) {
      data.townKey = held?.key ?? null
      data.madeUnder = held?.ruler ?? null
    }
    return data
  }

/**
 * A place is a company's by its keeper's word: whoever may change the place
 * (above) links it to a registered company they keep, and may take the link
 * off, an editor like anyone else; only admins link any. One the town says
 * owns the place (companyOwns) stays, but for staff: that changes by
 * src/lib/ownership.ts, never by an edit. The wares are kept as they're read,
 * tidied; what isn't a list of them is left for the field to refuse.
 */
export const companyLinked: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  if (data.wares !== undefined) data.wares = readWares(data.wares) ?? data.wares
  if (req.context[SERVERS_OWN]) return data
  const { user } = req
  const linked = idOf(originalDoc?.company)
  const owned = originalDoc?.companyOwns === true && linked !== null
  const company = data.company === undefined ? linked : idOf(data.company)
  const staff = !user || hasRole(user, 'editor', 'admin')
  if (user && !hasRole(user, 'admin') && !(owned && !staff) && company !== null && company !== linked) {
    const found = await req.payload.findByID({ collection: 'companies', id: company, depth: 0, disableErrors: true, overrideAccess: true, req })
    if (!found || found.state !== 'registered' || idOf(found.keeper) !== user.id) throw refuse('Only whoever keeps a registered company can put its name on a place.')
  }
  if (staff) {
    // One owner at most, whichever the staff have just named; and none without its company.
    const owner = data.owner === undefined ? originalDoc?.owner : data.owner
    if (data.companyOwns && (company === null || (owned && owner))) data.companyOwns = false
    if (data.companyOwns && owner) Object.assign(data, { owner: null, ownerOutside: false })
    return data
  }
  if (owned) return { ...data, company: linked }
  if (company === null || company === linked) return data
  // Linking says whose shop it is; that the company owns the place is the town's to say.
  return { ...data, companyOwns: false }
}

/** A company's page lists its shops, and theirs name it: made again when one of them changes. */
export const showsAtCompany: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  if (doc.company || previousDoc?.company) remakeBusiness([doc.id])
  return doc
}

/** Clears out what's been in the trash longer than it's kept, as something else is put there: no schedule does it. */
export const emptyOldTrash: CollectionAfterChangeHook = async ({ collection, doc, previousDoc, req }) => {
  if (!doc.deletedAt || previousDoc?.deletedAt) return doc
  await req.payload
    .delete({
      collection: collection.slug as (typeof FEATURES)[number],
      where: { and: [{ deletedAt: { less_than: new Date(Date.now() - TRASH_DAYS * 86_400_000).toISOString() } }, { keepInTrash: { not_equals: true } }] },
      trash: true,
      overrideAccess: true,
      depth: 0,
      req,
    })
    .catch((error: unknown) => req.payload.logger.error({ err: error, msg: 'The map’s trash wasn’t emptied' }))
  return doc
}

export const pointOf = (value: unknown): Point | null => {
  const point = value as { x?: unknown; z?: unknown } | null | undefined
  return isCoordinate(point?.x) && isCoordinate(point?.z) ? [point.x, point.z] : null
}

/** A path's points, sampled along each segment. */
export const pathPoints = (value: unknown): Point[] =>
  Array.isArray(value) && value.every(isPoint) ? samplePath(value as Point[]) : []
