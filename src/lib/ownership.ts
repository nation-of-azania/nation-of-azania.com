import { APIError, type PayloadRequest } from 'payload'

import { mapRightsFor, mayDrawInTown } from '../access/maps'
import { worldTowns } from '../access/standing'
import { SERVERS_OWN } from '../collections/maps/shared'
import type { Place } from '../payload-types'
import { actingNames, CLAIMS_WAITING, isOneOf, isPlayerName, livesIn, rulesIn } from '../maps/standing'

/**
 * Whose place it is (Places → owner), in any town on the map: a resident
 * says a place is theirs and the town's mayor confirms it, or the mayor
 * names someone outright, who may live anywhere: the embassy of another
 * nation is its ambassador's. The owner writes the place's name, description
 * and hours (src/maps/standing.ts). It's the map's word alone and says
 * nothing about who holds the plot in the game.
 */

/**
 * A resident: it's mine ('ask'), and never mind ('withdraw'). The owner: not
 * any more ('release'). The mayor: it's this player's ('grant', whoever
 * asked when no name is given), no it isn't ('decline'), and nobody's ('clear').
 */
export type OwnershipAct = { act: 'ask' | 'withdraw' | 'release' | 'grant' | 'decline' | 'clear'; player?: string }

export type Ownership = { owner: string | null; ownerOutside: boolean; ownerAsked: string | null; place: Place }

const refuse = (message: string, status = 403) => new APIError(message, status, null, true)

export async function changeOwnership(req: PayloadRequest, id: number, asked: OwnershipAct): Promise<Ownership> {
  if (!req.user) throw refuse('Sign in first.', 401)
  const place = await req.payload.findByID({ collection: 'places', id, depth: 0, disableErrors: true, req })
  if (!place) throw refuse('That place is no longer on the map.', 404)
  const names = actingNames(req.user)
  const towns = await worldTowns(req)
  const town = towns?.find(({ key }) => key === place.townKey) ?? null
  const save = async (data: { owner?: string | null; ownerOutside?: boolean; ownerAsked?: string | null }) => {
    const saved = await req.payload.update({ collection: 'places', id, data, depth: 0, overrideAccess: true, req, context: { [SERVERS_OWN]: true } })
    return { owner: saved.owner ?? null, ownerOutside: saved.ownerOutside === true, ownerAsked: saved.ownerAsked ?? null, place: saved }
  }

  if (asked.act === 'withdraw') {
    if (!isOneOf(place.ownerAsked, names)) throw refuse('You haven’t asked for this place.')
    return save({ ownerAsked: null })
  }
  if (asked.act === 'release') {
    if (!isOneOf(place.owner, names)) throw refuse('This place isn’t yours.')
    return save({ owner: null, ownerOutside: false })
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
    return save(rulesIn([me], town) ? { owner: me, ownerOutside: false, ownerAsked: null } : { ownerAsked: me })
  }

  if (!rulesIn(names, town) && !mayDrawInTown(await mapRightsFor(req), typeof place.town === 'number' ? place.town : null)) {
    throw refuse('Only the town’s mayor says whose place this is.')
  }
  if (asked.act === 'decline') return save({ ownerAsked: null })
  if (asked.act === 'clear') return save({ owner: null, ownerOutside: false })
  const wanted = (asked.player ?? place.ownerAsked ?? '').trim()
  if (!wanted) throw refuse('Say who it belongs to.', 400)
  if (!isPlayerName(wanted)) throw refuse('That isn’t a player’s name. A Bedrock name starts with a dot.', 400)
  // Spelt as the map spells it, where it knows them: someone in no town is taken as written.
  const spelt = (people: typeof towns) => people.flatMap(({ ruler, people }) => [ruler ?? '', ...people]).find((name) => name.toLowerCase() === wanted.toLowerCase())
  const resident = spelt([town])
  // Whoever asked did so as a resident: having left since, they're only given it by name.
  if (!resident && !asked.player) throw refuse(`${wanted} doesn’t live in this town any more.`, 400)
  return save({ owner: resident ?? spelt(towns) ?? wanted, ownerOutside: !resident, ownerAsked: null })
}
