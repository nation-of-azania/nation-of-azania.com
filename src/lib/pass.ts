import { APIError, type Payload, type PayloadRequest } from 'payload'

import { worldTowns } from '../access/standing'
import { playerNames } from '../maps/cartography'
import { mapPlace, spoken, type MapPlace } from '../maps/data'
import { isAt } from '../maps/reviews'
import { dayOf, isStampable, showStamps, type Pass, type PassAct, type PassAnswer, type ShownStamp, type Stamp } from '../pass/pass'
import type { Stamp as StampRow, User } from '../payload-types'

import { accountsOf } from './playerAccounts'
import { look, type Look } from './reviews'

/**
 * Azeegle Pass on the server (src/pass/pass.ts): stamping it, reading one's
 * own, and the pages of those that are shown. A stamp is one request: the
 * live map is read as they press, and that they're at the place is all
 * that's taken from it. Neither where they were nor the time is kept, and
 * Azeegle GovSec's record of positions is never asked. Nothing runs or
 * watches in between.
 */

const refuse = (message: string, status = 403, away?: true) => new APIError(message, status, away ? { away } : null, true)

const stampOf = (row: StampRow): Stamp => ({
  id: row.id,
  place: row.place == null ? null : typeof row.place === 'number' ? row.place : row.place.id,
  name: row.name,
  category: row.category,
  town: row.town ?? null,
  on: row.on,
  first: row.first === true,
})

async function stampsOf(payload: Payload, holder: number): Promise<Stamp[]> {
  const { docs } = await payload.find({ collection: 'stamps', where: { holder: { equals: holder } }, sort: 'id', limit: 0, pagination: false, depth: 0 })
  return docs.map(stampOf)
}

const passOf = async (payload: Payload, user: User): Promise<Pass> => ({
  player: playerNames(user)[0] ?? null,
  shown: user.passShown === true,
  stamps: await stampsOf(payload, user.id),
})

/** The signed-in reader's own. */
export async function ownPass({ payload, user }: PayloadRequest): Promise<PassAnswer> {
  if (!user) throw refuse('Sign in first.', 401)
  return { pass: await passOf(payload, user) }
}

/** The town the place is in, by its name today. */
async function townNameOf(req: PayloadRequest, place: MapPlace): Promise<string | null> {
  if (place.town !== null) {
    const town = await req.payload.findByID({ collection: 'towns', id: place.town, depth: 0, disableErrors: true, select: { name: true }, req })
    return town ? spoken(town.name) : null
  }
  // Only for one abroad is the world's reading asked.
  const town = place.townKey ? (await worldTowns(req))?.find(({ key }) => key === place.townKey) : null
  return town ? spoken(town.name) : null
}

async function stamp(req: PayloadRequest, user: User, sent: Record<string, unknown>, read: Look): Promise<PassAnswer> {
  const { payload } = req
  const id = Number(sent.place)
  const doc = Number.isInteger(id) ? await payload.findByID({ collection: 'places', id, depth: 0, disableErrors: true, req }) : null
  const place = doc && mapPlace(doc)
  if (!place) throw refuse('That place is no longer on the map.', 404)
  if (!isStampable(place.category)) throw refuse('People’s homes have no stamp.')
  const names = playerNames(user)
  if (!names.length) throw refuse('Your account has no confirmed player yet, so the map can’t tell which one is you.')
  const had = async () => (await payload.find({ collection: 'stamps', where: { and: [{ holder: { equals: user.id } }, { place: { equals: id } }] }, limit: 1, pagination: false, depth: 0, req })).docs[0]
  const before = await had()
  if (before) return { stamp: stampOf(before), had: true }

  const reading = await read()
  if (reading.offline) throw refuse('The Rulercraft map isn’t answering. Try again in a moment.', 503)
  const seen = reading.players.filter(({ name }) => names.some((mine) => mine.toLowerCase() === name.toLowerCase()))
  if (!seen.length) throw refuse('The map can’t see you. Be online in the main world (not the Nether or the End), and not invisible or hidden from the map.', 409, true)
  if (!seen.some(({ x, z }) => isAt(place, [x, z]))) throw refuse(`The map sees you, but not at ${place.name}. Come a little closer.`, 409, true)

  const [town, { totalDocs: others }] = await Promise.all([townNameOf(req, place), payload.count({ collection: 'stamps', where: { place: { equals: id } }, req })])
  const data = { holder: user.id, place: id, name: place.name, category: place.category, town, on: dayOf(sent.day, Date.now()), first: others === 0 }
  try {
    return { stamp: stampOf(await payload.create({ collection: 'stamps', data, depth: 0 })) }
  } catch (error) {
    // Pressed twice at once: the other press made it.
    const now = await had()
    if (now) return { stamp: stampOf(now), had: true }
    throw error
  }
}

export async function doPass(req: PayloadRequest, act: PassAct, sent: Record<string, unknown>, read: Look = look): Promise<PassAnswer> {
  const { payload } = req
  const user = req.user as User | null
  if (!user) throw refuse('Sign in first.', 401)
  if (act === 'stamp') return stamp(req, user, sent, read)
  if (act === 'remove') {
    const { docs } = await payload.delete({ collection: 'stamps', where: { and: [{ id: { equals: Number(sent.stamp) || 0 } }, { holder: { equals: user.id } }] }, depth: 0, req })
    if (!docs.length) throw refuse('That stamp isn’t in your pass.', 404)
    return { pass: await passOf(payload, user) }
  }
  if (act === 'show' && !playerNames(user).length) throw refuse('A pass is shown under its player’s name, and your account has none confirmed yet.')
  const saved = await payload.update({ collection: 'users', id: user.id, data: { passShown: act === 'show' }, depth: 0, req })
  return { pass: await passOf(payload, saved) }
}

/** A pass its holder shows, by any of their player's names; null for one that isn't, or isn't there, which look the same. */
export async function shownPass(payload: Payload, name: string): Promise<{ player: string; stamps: ShownStamp[] } | null> {
  const holder = (await accountsOf(payload, name)).find((account) => account.passShown)
  const player = holder && playerNames(holder)[0]
  return holder && player ? { player, stamps: showStamps(await stampsOf(payload, holder.id)) } : null
}

/** How many have stamped at a place: read as its page is made, so no reader costs anything. */
export async function stampedAt(payload: Payload, place: Pick<MapPlace, 'id' | 'category'>): Promise<number> {
  return isStampable(place.category) ? (await payload.count({ collection: 'stamps', where: { place: { equals: place.id } } })).totalDocs : 0
}
