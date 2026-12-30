import { APIError, type Payload, type PayloadRequest } from 'payload'

import { hasRole } from '../access'
import { worldTowns } from '../access/standing'
import { playerNames } from '../maps/cartography'
import { mapEvent, mapPlace, spoken, type MapPlace } from '../maps/data'
import type { LivePlayer } from '../maps/players'
import { isAt } from '../maps/reviews'
import { showBooks, type ShownBook } from '../pass/books'
import { dayOf, eventStampTime, isAtEvent, isStampable, showStamps, type Pass, type PassAct, type PassAnswer, type ShownStamp, type Stamp } from '../pass/pass'
import type { Stamp as StampRow, User } from '../payload-types'

import { accountsOf } from './playerAccounts'
import { heldBooks, letGo, shelfAt } from './books'
import { arrivalAt, look, reviewsBy, type Look } from './reviews'

/**
 * Azeegle Pass on the server (src/pass/pass.ts): stamping it, reading one's
 * own, and the pages of those that are shown. A stamp is one request: the
 * live map is read as they press, and that they're at the place is all
 * that's taken from it. Neither where they were nor the time is kept, and
 * Azeegle GovSec's record of positions is never asked. Nothing runs or
 * watches in between. The same look begins the minute's stay that a review
 * asks for (./reviews.ts), so a visit has one press and not two.
 */

const refuse = (message: string, status = 403, away?: true) => new APIError(message, status, away ? { away } : null, true)

const idOf = (value: number | { id: number } | null | undefined): number | null => (value == null ? null : typeof value === 'number' ? value : value.id)

const stampOf = (row: StampRow): Stamp => ({
  id: row.id,
  place: idOf(row.place),
  event: idOf(row.event),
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

const passOf = async (payload: Payload, user: User): Promise<Pass> => {
  const [stamps, reviews, books] = await Promise.all([stampsOf(payload, user.id), reviewsBy(payload, user.id), heldBooks(payload, user.id)])
  return { player: playerNames(user)[0] ?? null, shown: user.passShown === true, stamps, reviews, books, ...(hasRole(user, 'admin') ? { maker: true as const } : {}) }
}

/** The signed-in reader's own. */
export async function ownPass({ payload, user }: PayloadRequest): Promise<PassAnswer> {
  if (!user) throw refuse('Sign in first.', 401)
  return { pass: await passOf(payload, user) }
}

/** The town a place or an event is in, by its name today. */
async function townNameOf(req: PayloadRequest, place: Pick<MapPlace, 'town' | 'townKey'>): Promise<string | null> {
  if (place.town !== null) {
    const town = await req.payload.findByID({ collection: 'towns', id: place.town, depth: 0, disableErrors: true, select: { name: true }, req })
    return town ? spoken(town.name) : null
  }
  // Only for one abroad is the world's reading asked.
  const town = place.townKey ? (await worldTowns(req))?.find(({ key }) => key === place.townKey) : null
  return town ? spoken(town.name) : null
}

type Presses = { req: PayloadRequest; user: User; names: string[]; day: unknown }

/** Who of theirs the live map shows now, and by which reading of it. Refused when it shows none. */
async function whereabouts(names: readonly string[], read: Look): Promise<{ seen: LivePlayer[]; at: number }> {
  const reading = await read()
  if (reading.offline) throw refuse('The Rulercraft map isn’t answering. Try again in a moment.', 503)
  const seen = reading.players.filter(({ name }) => names.some((mine) => mine.toLowerCase() === name.toLowerCase()))
  if (!seen.length) throw refuse('The map can’t see you. Be online in the main world (not the Nether or the End), and not invisible or hidden from the map.', 409, true)
  return { seen, at: reading.at }
}

/** The one they have of it, if they do. */
const hadBy = ({ req, user }: Presses, of: { place: number } | { event: number }): Promise<StampRow | undefined> => {
  const [field, id] = Object.entries(of)[0]
  return req.payload.find({ collection: 'stamps', where: { and: [{ holder: { equals: user.id } }, { [field]: { equals: id } }] }, limit: 1, pagination: false, depth: 0, req }).then(({ docs }) => docs[0])
}

/** Prints it: the town as it's named today, and whether nobody had it before. */
async function print(asker: Presses, of: { place: number } | { event: number }, what: { name: string; category: Stamp['category'] } & Pick<MapPlace, 'town' | 'townKey'>): Promise<{ stamp: Stamp; had?: true }> {
  const { req, user } = asker
  const [field, id] = Object.entries(of)[0]
  const [town, { totalDocs: others }] = await Promise.all([townNameOf(req, what), req.payload.count({ collection: 'stamps', where: { [field]: { equals: id } }, req })])
  const data = { holder: user.id, ...of, name: what.name, category: what.category, town, on: dayOf(asker.day, Date.now()), first: others === 0 }
  try {
    return { stamp: stampOf(await req.payload.create({ collection: 'stamps', data, depth: 0 })) }
  } catch (error) {
    // Pressed twice at once: the other press made it.
    const now = await hadBy(asker, of)
    if (now) return { stamp: stampOf(now), had: true }
    throw error
  }
}

async function stampPlace(asker: Presses, id: number, read: Look): Promise<PassAnswer> {
  const { req, user, names } = asker
  const doc = Number.isInteger(id) ? await req.payload.findByID({ collection: 'places', id, depth: 0, disableErrors: true, req }) : null
  const place = doc && mapPlace(doc)
  if (!place) throw refuse('That place is no longer on the map.', 404)
  if (!isStampable(place.category)) throw refuse('People’s homes have no stamp.')
  if (!names.length) throw refuse('Your account has no confirmed player yet, so the map can’t tell which one is you.')
  const [before, { mine, begin }, shelf] = await Promise.all([hadBy(asker, { place: id }), arrivalAt(req, user, place), shelfAt(req, user.id, id)])
  const theirs = { ...(mine ? { mine } : {}), ...(shelf.held.length ? { holds: shelf.held } : {}) }
  // Nothing left here that asks for being here.
  if (before && !begin && !shelf.toGet.length) return { stamp: stampOf(before), had: true, ...theirs }

  const { seen, at } = await whereabouts(names, read)
  const here = seen.find(({ x, z }) => isAt(place, [x, z]))
  if (!here) throw refuse(`The map sees you, but not at ${place.name}. Come a little closer.`, 409, true)
  const printed = before ? { stamp: stampOf(before), had: true } : await print(asker, { place: id }, place)
  // The stamp first: a book picked up now has it in it.
  const books = await shelf.settle(dayOf(asker.day, Date.now()))
  return { ...printed, ...theirs, ...(begin ? { stay: begin(here.name, at) } : {}), ...(books.got.length || books.sealed.length ? { books } : {}) }
}

async function stampEvent(asker: Presses, id: number, read: Look): Promise<PassAnswer> {
  const { req, names } = asker
  const doc = Number.isInteger(id) ? await req.payload.findByID({ collection: 'events', id, depth: 0, disableErrors: true, req }) : null
  const event = doc && mapEvent(doc)
  if (!event) throw refuse('That event is no longer on the map.', 404)
  if (!names.length) throw refuse('Your account has no confirmed player yet, so the map can’t tell which one is you.')
  const before = await hadBy(asker, { event: id })
  if (before) return { stamp: stampOf(before), had: true }
  const time = eventStampTime(event, Date.now())
  if (time !== 'open') throw refuse(time === 'before' ? 'Its stamp comes out half an hour before it begins.' : 'It’s over, and its stamp has been put away.', 409)
  const held = event.place === null ? null : await req.payload.findByID({ collection: 'places', id: event.place, depth: 0, disableErrors: true, req })
  const place = held && mapPlace(held)

  const { seen } = await whereabouts(names, read)
  if (!seen.some(({ x, z }) => isAtEvent(event, place, [x, z]))) throw refuse(`The map sees you, but not at ${event.title}. Come a little closer.`, 409, true)
  return print(asker, { event: id }, { name: event.title, category: 'event', town: event.town, townKey: event.townKey })
}

export async function doPass(req: PayloadRequest, act: PassAct, sent: Record<string, unknown>, read: Look = look): Promise<PassAnswer> {
  const { payload } = req
  const user = req.user as User | null
  if (!user) throw refuse('Sign in first.', 401)
  if (act === 'stamp') {
    const asker = { req, user, names: playerNames(user), day: sent.day }
    return sent.event === undefined ? stampPlace(asker, Number(sent.place), read) : stampEvent(asker, Number(sent.event), read)
  }
  if (act === 'remove') {
    const { docs } = await payload.delete({ collection: 'stamps', where: { and: [{ id: { equals: Number(sent.stamp) || 0 } }, { holder: { equals: user.id } }] }, depth: 0, req })
    if (!docs.length) throw refuse('That stamp isn’t in your pass.', 404)
    return { pass: await passOf(payload, user) }
  }
  if (act === 'leave') {
    if (!(await letGo(req, user.id, String(sent.book)))) throw refuse('That book isn’t in your pass.', 404)
    return { pass: await passOf(payload, user) }
  }
  if (act === 'show' && !playerNames(user).length) throw refuse('A pass is shown under its player’s name, and your account has none confirmed yet.')
  const saved = await payload.update({ collection: 'users', id: user.id, data: { passShown: act === 'show' }, depth: 0, req })
  return { pass: await passOf(payload, saved) }
}

/** A pass its holder shows, by any of their player's names; null for one that isn't, or isn't there, which look the same. */
export async function shownPass(payload: Payload, name: string): Promise<{ player: string; stamps: ShownStamp[]; books: ShownBook[] } | null> {
  const holder = (await accountsOf(payload, name)).find((account) => account.passShown)
  const player = holder && playerNames(holder)[0]
  if (!holder || !player) return null
  const [stamps, books] = await Promise.all([stampsOf(payload, holder.id), heldBooks(payload, holder.id)])
  return { player, stamps: showStamps(stamps), books: showBooks(books) }
}

/** How many have stamped at a place: read as its page is made, so no reader costs anything. */
export async function stampedAt(payload: Payload, place: Pick<MapPlace, 'id' | 'category'>): Promise<number> {
  return isStampable(place.category) ? (await payload.count({ collection: 'stamps', where: { place: { equals: place.id } } })).totalDocs : 0
}

/** How many have an event's stamp: who came, in a number, and never who. */
export const stampedAtEvent = async (payload: Payload, event: number): Promise<number> => (await payload.count({ collection: 'stamps', where: { event: { equals: event } } })).totalDocs
