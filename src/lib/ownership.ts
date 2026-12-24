import { APIError, type PayloadRequest } from 'payload'

import { hasRole } from '../access'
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
 *
 * The owner may be a company of Azeegle Business instead: the company the
 * place belongs to (Places → company), with the town's word that it owns it
 * (companyOwns), and no player beside it. A resident asks for a company they
 * keep; the mayor names any in the register. Whoever keeps the company then
 * has the owner's say, and gives the place up in its name.
 */

/**
 * A resident: it's mine ('ask'), and never mind ('withdraw'). The owner: not
 * any more ('release'). The mayor: it's this player's ('grant', whoever
 * asked when no name is given), no it isn't ('decline'), and nobody's ('clear').
 * With `company`, 'ask' and 'grant' are about that company, not a player.
 */
export type OwnershipAct = { act: 'ask' | 'withdraw' | 'release' | 'grant' | 'decline' | 'clear'; player?: string; company?: number }

/** How a place stands: a player owns it, or `company` does (companyOwns), or nobody. */
export type Ownership = {
  owner: string | null
  ownerOutside: boolean
  ownerAsked: string | null
  company: number | null
  companyOwns: boolean
  companyAsked: number | null
  place: Place
}

const refuse = (message: string, status = 403) => new APIError(message, status, null, true)
const idOf = (value: number | { id: number } | null | undefined): number | null => (value == null ? null : typeof value === 'number' ? value : value.id)

type Said = { owner?: string | null; ownerOutside?: boolean; ownerAsked?: string | null; company?: number | null; companyOwns?: boolean; companyAsked?: number | null }
const NOT_ASKED = { ownerAsked: null, companyAsked: null } satisfies Said

export async function changeOwnership(req: PayloadRequest, id: number, asked: OwnershipAct): Promise<Ownership> {
  const { user } = req
  if (!user) throw refuse('Sign in first.', 401)
  const place = await req.payload.findByID({ collection: 'places', id, depth: 0, disableErrors: true, req })
  if (!place) throw refuse('That place is no longer on the map.', 404)
  const names = actingNames(user)
  const towns = await worldTowns(req)
  const town = towns?.find(({ key }) => key === place.townKey) ?? null
  /** The company that owns it now; null when a player does, or nobody. */
  const holder = place.companyOwns ? idOf(place.company) : null
  // A company that owned it leaves with its name: it isn't its shop either.
  const nobodys: Said = { owner: null, ownerOutside: false, companyOwns: false, ...(holder === null ? {} : { company: null }) }
  const save = async (data: Said): Promise<Ownership> => {
    const saved = await req.payload.update({ collection: 'places', id, data, depth: 0, overrideAccess: true, req, context: { [SERVERS_OWN]: true } })
    return {
      owner: saved.owner ?? null,
      ownerOutside: saved.ownerOutside === true,
      ownerAsked: saved.ownerAsked ?? null,
      company: idOf(saved.company),
      companyOwns: saved.companyOwns === true,
      companyAsked: idOf(saved.companyAsked),
      place: saved,
    }
  }
  /** A company of the register, or a refusal; whoever keeps it is not for telling. */
  const registered = async (company: number) => {
    const found = await req.payload.findByID({ collection: 'companies', id: company, depth: 0, disableErrors: true, overrideAccess: true, req })
    if (!found || found.state !== 'registered') throw refuse('That company isn’t in the register any more.', 404)
    return { id: found.id, keeper: idOf(found.keeper) }
  }
  const keeps = async (company: number) => !user.mapBarred && (await registered(company)).keeper === user.id

  if (asked.act === 'withdraw') {
    if (!isOneOf(place.ownerAsked, names)) throw refuse('You haven’t asked for this place.')
    return save(NOT_ASKED)
  }
  if (asked.act === 'release') {
    if (!(holder === null ? isOneOf(place.owner, names) : await keeps(holder))) throw refuse('This place isn’t yours.')
    return save(nobodys)
  }
  if (!towns) throw refuse('The Rulercraft map isn’t answering, so we can’t tell who lives here. Try again in a few minutes.', 503)
  if (!town) throw refuse('Only a place inside a town can have an owner.', 400)
  const given = (company: number): Said => ({ ...NOT_ASKED, owner: null, ownerOutside: false, company, companyOwns: true })

  if (asked.act === 'ask') {
    const me = names.find((name) => livesIn([name], town))
    if (!me) throw refuse('Only someone who lives in the town can say a place is theirs.')
    const company = asked.company ?? null
    if (company !== null && !(await keeps(company))) throw refuse('Only whoever keeps a company can say a place is its.')
    if (company === null ? isOneOf(place.owner, names) : company === holder) throw refuse('It’s already yours.', 409)
    if (place.ownerAsked && livesIn([place.ownerAsked], town) && !isOneOf(place.ownerAsked, names)) throw refuse('Someone else has asked already. The mayor decides.', 409)
    const { totalDocs } = await req.payload.count({ collection: 'places', where: { ownerAsked: { equals: me } }, req })
    if (totalDocs >= CLAIMS_WAITING) throw refuse(`You’re waiting on ${CLAIMS_WAITING} places already. Let the mayor answer those first.`, 429)
    // The mayor needs nobody's leave.
    if (rulesIn([me], town)) return save(company === null ? { ...nobodys, ...NOT_ASKED, owner: me } : given(company))
    return save({ ownerAsked: me, companyAsked: company })
  }

  if (!rulesIn(names, town) && !mayDrawInTown(await mapRightsFor(req), typeof place.town === 'number' ? place.town : null)) {
    throw refuse('Only the town’s mayor says whose place this is.')
  }
  if (asked.act === 'decline') return save(NOT_ASKED)
  if (asked.act === 'clear') return save(nobodys)
  // A company, named, or as whoever asked said.
  const company = asked.company ?? (asked.player ? null : idOf(place.companyAsked))
  if (company !== null) {
    const found = await registered(company)
    // Azeegle's own: nobody keeps them, so nobody could say no.
    if (found.keeper === null && !hasRole(user, 'editor', 'admin')) throw refuse('Nobody looks after that company, so only Azania’s editors can give it a place.')
    return save(given(company))
  }
  const wanted = (asked.player ?? place.ownerAsked ?? '').trim()
  if (!wanted) throw refuse('Say who it belongs to.', 400)
  if (!isPlayerName(wanted)) throw refuse('That isn’t a player’s name. A Bedrock name starts with a dot.', 400)
  // Spelt as the map spells it, where it knows them: someone in no town is taken as written.
  const spelt = (people: typeof towns) => people.flatMap(({ ruler, people }) => [ruler ?? '', ...people]).find((name) => name.toLowerCase() === wanted.toLowerCase())
  const resident = spelt([town])
  // Whoever asked did so as a resident: having left since, they're only given it by name.
  if (!resident && !asked.player) throw refuse(`${wanted} doesn’t live in this town any more.`, 400)
  return save({ ...nobodys, ...NOT_ASKED, owner: resident ?? spelt(towns) ?? wanted, ownerOutside: !resident })
}
