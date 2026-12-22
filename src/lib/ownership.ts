import { APIError, type PayloadRequest } from 'payload'

import { mapRightsFor, mayDrawInTown } from '../access/maps'
import { worldTowns } from '../access/standing'
import { SERVERS_OWN } from '../collections/maps/shared'
import type { Place } from '../payload-types'
import { actingNames, CLAIMS_WAITING, isOneOf, livesIn, rulesIn } from '../maps/standing'

/**
 * Whose place it is (Places → owner), in any town on the map: a resident
 * says a place is theirs and the town's mayor confirms it, or the mayor
 * names a resident outright. The owner writes the place's name, description
 * and hours (src/maps/standing.ts). It's the map's word alone and says
 * nothing about who holds the plot in the game.
 */

/**
 * A resident: it's mine ('ask'), and never mind ('withdraw'). The owner: not
 * any more ('release'). The mayor: it's this resident's ('grant', whoever
 * asked when no name is given), no it isn't ('decline'), and nobody's ('clear').
 */
export type OwnershipAct = { act: 'ask' | 'withdraw' | 'release' | 'grant' | 'decline' | 'clear'; player?: string }

export type Ownership = { owner: string | null; ownerAsked: string | null; place: Place }

const refuse = (message: string, status = 403) => new APIError(message, status, null, true)

export async function changeOwnership(req: PayloadRequest, id: number, asked: OwnershipAct): Promise<Ownership> {
  if (!req.user) throw refuse('Sign in first.', 401)
  const place = await req.payload.findByID({ collection: 'places', id, depth: 0, disableErrors: true, req })
  if (!place) throw refuse('That place is no longer on the map.', 404)
  const names = actingNames(req.user)
  const towns = await worldTowns(req)
  const town = towns?.find(({ key }) => key === place.townKey) ?? null
  const save = async (data: { owner?: string | null; ownerAsked?: string | null }) => {
    const saved = await req.payload.update({ collection: 'places', id, data, depth: 0, overrideAccess: true, req, context: { [SERVERS_OWN]: true } })
    return { owner: saved.owner ?? null, ownerAsked: saved.ownerAsked ?? null, place: saved }
  }

  if (asked.act === 'withdraw') {
    if (!isOneOf(place.ownerAsked, names)) throw refuse('You haven’t asked for this place.')
    return save({ ownerAsked: null })
  }
  if (asked.act === 'release') {
    if (!isOneOf(place.owner, names)) throw refuse('This place isn’t yours.')
    return save({ owner: null })
  }
  if (!towns) throw refuse('The Rulercraft map isn’t answering, so we can’t tell who lives here. Try again in a few minutes.', 503)
  if (!town) throw refuse('Only a place inside a town can have an owner.', 400)

  if (asked.act === 'ask') {
    const me = names.find((name) => livesIn([name], town))
    if (!me) throw refuse('Only someone who lives in the town can say a place is theirs.')
    if (isOneOf(place.owner, names)) throw refuse('It’s already yours.', 409)
    if (place.ownerAsked && livesIn([place.ownerAsked], town) && !isOneOf(place.ownerAsked, names)) throw refuse('Someone else has asked already. The mayor decides.', 409)
    const { totalDocs } = await req.payload.count({ collection: 'places', where: { ownerAsked: { equals: me } }, req })
    if (totalDocs >= CLAIMS_WAITING) throw refuse(`You’re waiting on ${CLAIMS_WAITING} places already. Let the mayor answer those first.`, 429)
    // The mayor needs nobody's leave.
    return save(rulesIn([me], town) ? { owner: me, ownerAsked: null } : { ownerAsked: me })
  }

  if (!rulesIn(names, town) && !mayDrawInTown(await mapRightsFor(req), typeof place.town === 'number' ? place.town : null)) {
    throw refuse('Only the town’s mayor says whose place this is.')
  }
  if (asked.act === 'decline') return save({ ownerAsked: null })
  if (asked.act === 'clear') return save({ owner: null })
  const wanted = (asked.player ?? place.ownerAsked ?? '').trim()
  const resident = [town.ruler ?? '', ...town.people].find((name) => name && name.toLowerCase() === wanted.toLowerCase())
  if (!resident) throw refuse(wanted ? `${wanted} doesn’t live in this town.` : 'Say who it belongs to.', 400)
  return save({ owner: resident, ownerAsked: null })
}
