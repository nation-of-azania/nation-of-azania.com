import { APIError, type PayloadRequest } from 'payload'

import { mapRightsFor } from '../access/maps'
import { worldTowns } from '../access/standing'
import { SERVERS_OWN } from '../collections/maps/shared'
import { isStaff, mayorTowns } from '../maps/cartography'
import { abroadPhotoRow } from '../maps/photos'
import { ABOUT_MAX, actingNames, mayWriteAbout } from '../maps/standing'

/**
 * A town's description, a few lines at its page's head, in any nation
 * alike: its mayor's, as the Rulercraft map names them, and staff's
 * (src/maps/standing.ts → mayWriteAbout). One of Azania's towns keeps it on
 * itself; a town abroad beside its photos (Abroad photos), which its page
 * reads anyway. It stays when the town gets a new mayor, who may change it.
 */

/** One of Azania's towns by its id, or a town abroad by Towny's. */
export type Described = { kind: 'town'; id: number } | { kind: 'abroad-town'; id: string; slug: string }

const refuse = (message: string, status = 403) => new APIError(message, status, null, true)

const NOT_YOURS = 'A town’s description is its mayor’s to write.'

/** Saves it, and says which of Azania's towns it was, for its page's address. */
export async function describe(req: PayloadRequest, town: Described, text: string): Promise<{ about: string | null; slug: string }> {
  const { payload, user } = req
  if (!user) throw refuse('Sign in first.', 401)
  const about = text.trim() || null
  if (about && about.length > ABOUT_MAX) throw refuse(`At most ${ABOUT_MAX} characters.`, 400)
  const account = user as Parameters<typeof isStaff>[0] & Parameters<typeof mayorTowns>[0] & Parameters<typeof actingNames>[0]
  const writer = { staff: isStaff(account), anywhere: (await mapRightsFor(req)).anywhere, mayorOf: mayorTowns(account), actsAs: actingNames(account) }

  if (town.kind === 'town') {
    const own = await payload.findByID({ collection: 'towns', id: town.id, depth: 0, disableErrors: true, select: { ruler: true, slug: true }, req })
    if (!own) throw refuse('That town is no longer on the map.', 404)
    if (!mayWriteAbout(writer, { id: town.id, ruler: own.ruler ?? null })) throw refuse(NOT_YOURS)
    await payload.update({ collection: 'towns', id: town.id, data: { about }, depth: 0, overrideAccess: true, req })
    return { about, slug: own.slug }
  }

  const towns = await worldTowns(req)
  if (!towns) throw refuse('The Rulercraft map isn’t answering, so we can’t tell whose town this is. Try again in a few minutes.', 503)
  const abroad = towns.find(({ key }) => key === town.id)
  if (!abroad) throw refuse('That town is no longer on the map.', 404)
  if (!mayWriteAbout(writer, { id: null, ruler: abroad.ruler })) throw refuse(NOT_YOURS)
  const ours = await payload.count({ collection: 'towns', where: { and: [{ townyId: { equals: town.id } }, { azanian: { equals: true } }, { present: { equals: true } }] }, req })
  if (ours.totalDocs) throw refuse('This town is one of Azania’s now. Open it again from the map.', 409)
  const row = abroadPhotoRow(town)
  const { docs } = await payload.find({
    collection: 'abroad-photos',
    where: { and: [{ kind: { equals: row.kind } }, { key: { equals: row.key } }] },
    limit: 1,
    depth: 0,
    select: { key: true },
    req,
  })
  const data = { about, aboutBy: user.id }
  // The rules were asked above; the collection's own are for the photos.
  if (docs[0]) await payload.update({ collection: 'abroad-photos', id: docs[0].id, data, depth: 0, overrideAccess: true, req, context: { [SERVERS_OWN]: true } })
  else if (about) await payload.create({ collection: 'abroad-photos', data: { ...row, ...data }, depth: 0, overrideAccess: true, req, context: { [SERVERS_OWN]: true } })
  return { about, slug: town.slug }
}
