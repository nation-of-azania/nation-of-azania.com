import { createHmac, timingSafeEqual } from 'node:crypto'

import { APIError, type Payload, type PayloadRequest } from 'payload'

import { worldTowns } from '../access/standing'
import { OWN } from '../business/azeegle'
import { nameKey } from '../business/rules'
import { mapPlace, type MapPlace } from '../maps/data'
import type { LivePlayers } from '../maps/players'
import {
  isAt,
  isOwnPlace,
  isReviewable,
  isSelfSigned,
  mayReply,
  passesFor,
  readReply,
  readReview,
  showReviews,
  STAY_LONGEST_MS,
  STAY_MS,
  STAY_SLACK_MS,
  VISIT_MS,
  type MyReview,
  type PlaceReviews,
  type ReviewAct,
  type ReviewAnswer,
  type StayBegun,
} from '../maps/reviews'
import { actingNames } from '../maps/standing'
import type { Company, Review, User } from '../payload-types'

import { feed } from './livePlayers'

/**
 * Reviews of places (src/maps/reviews.ts), each step a request to
 * /maps/reviews. Checking in begins with the press that stamps their pass
 * (./pass.ts, which asks `arrivalAt` here): the player is at the place then,
 * and still is a minute later ('stayed'), both times by the server's own
 * look at the live map. What it saw first goes to the browser
 * and back, signed, so nothing is kept of a stay that isn't finished, and
 * nothing here runs or watches in between. Azeegle GovSec's record of where
 * players were isn't asked, and mustn't be: an answer would give it away.
 */

const refuse = (message: string, status = 403, data?: { field?: string; over?: true }) => new APIError(message, status, data ?? null, true)

export type Look = () => Promise<LivePlayers>
let reader: Look | null = null
/** The live map as it is now, over one kept connection. Azeegle Pass looks through it as well (./pass.ts). */
export const look: Look = () => (reader ??= feed())()

type Stay = { user: number; place: number; player: string; at: number }

const sign = (secret: string, body: string) => createHmac('sha256', secret).update(`azeegle-review-stay|${body}`).digest()

function tokenOf(secret: string, stay: Stay): string {
  const body = Buffer.from(JSON.stringify(stay)).toString('base64url')
  return `${body}.${sign(secret, body).toString('base64url')}`
}

function stayOf(secret: string, token: unknown): Stay | null {
  if (typeof token !== 'string' || token.length > 600) return null
  const [body, signature] = token.split('.')
  if (!body || !signature) return null
  const [given, right] = [Buffer.from(signature, 'base64url'), sign(secret, body)]
  if (given.length !== right.length || !timingSafeEqual(given, right)) return null
  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Stay
}

const companyOf = (req: PayloadRequest, place: MapPlace): Promise<Company | null> | null =>
  place.company === null ? null : req.payload.findByID({ collection: 'companies', id: place.company, depth: 0, disableErrors: true, req })

/** The place's company, among those the asker keeps. */
const keptBy = (company: Company | null, user: number): number[] =>
  company?.keeper && (typeof company.keeper === 'number' ? company.keeper : company.keeper.id) === user ? [company.id] : []

const rowOf = async (req: PayloadRequest, place: number): Promise<Review | null> =>
  (await req.payload.find({ collection: 'reviews', where: { and: [{ place: { equals: place } }, { author: { equals: req.user!.id } }] }, limit: 1, pagination: false, depth: 0, req })).docs[0] ?? null

async function mineOf(req: PayloadRequest, row: Review | null): Promise<MyReview> {
  const until = row?.visitUntil ? Date.parse(row.visitUntil) : 0
  // The name on the review itself, or, for a new one, on the last they wrote anywhere.
  const last = row?.stars
    ? row
    : (await req.payload.find({ collection: 'reviews', where: { and: [{ author: { equals: req.user!.id } }, { stars: { exists: true } }] }, sort: '-writtenAt', limit: 1, pagination: false, depth: 0, req })).docs[0]
  return {
    visitUntil: until > Date.now() ? until : null,
    review: row?.stars ? { stars: row.stars, words: row.words ?? null, pen: row.pen ?? null } : null,
    hidden: row?.hidden === true,
    pen: last?.pen ?? null,
    player: row?.player ?? null,
  }
}

/** A place's reviews as readers see them. One small query, as its page is made or one of them changes. */
export async function reviewsOf(payload: Payload, place: Pick<MapPlace, 'id' | 'category'>, companySlug: string | null): Promise<PlaceReviews> {
  const at = Date.now()
  const { docs } = isReviewable(place.category)
    ? await payload.find({
        collection: 'reviews',
        where: { and: [{ place: { equals: place.id } }, { stars: { exists: true } }, { hidden: { not_equals: true } }] },
        limit: 0,
        pagination: false,
        depth: 0,
        select: { stars: true, words: true, pen: true, player: true, author: true, writtenAt: true, reply: true, repliedAt: true, replyHidden: true },
      })
    : { docs: [] }
  // Only for those signed with the writer's own name is it asked whether they show their pass.
  const signed = docs.flatMap((row) => (isSelfSigned(row) && typeof row.author === 'number' ? [{ id: row.id, author: row.author }] : []))
  const showing = signed.length
    ? await payload.find({ collection: 'users', where: { and: [{ id: { in: signed.map(({ author }) => author) } }, { passShown: { equals: true } }] }, limit: 0, pagination: false, depth: 0, select: {} })
    : { docs: [] }
  const accounts = new Set(showing.docs.map(({ id }) => id))
  return showReviews(docs, companySlug !== null && OWN.has(companySlug), at, new Set(signed.flatMap(({ id, author }) => (accounts.has(author) ? [id] : []))))
}

/**
 * What the asker may do about a review of the place, asked as they press
 * "I'm here" (./pass.ts): `mine` is what they have here, and `begin` starts
 * the minute from what the live map just showed. Both null for one who can't
 * review it: it's theirs, a home, or they're kept from the map; `begin` alone
 * for one who has checked in or written already.
 */
export async function arrivalAt(req: PayloadRequest, user: User, place: MapPlace): Promise<{ mine: MyReview | null; begin: ((player: string, at: number) => StayBegun) | null }> {
  const names = actingNames(user)
  if (!isReviewable(place.category) || !names.length || isOwnPlace(place, names, [])) return { mine: null, begin: null }
  if (isOwnPlace(place, names, keptBy((await companyOf(req, place)) ?? null, user.id))) return { mine: null, begin: null }
  const mine = await mineOf(req, await rowOf(req, place.id))
  if (mine.hidden || mine.review || mine.visitUntil) return { mine, begin: null }
  return { mine, begin: (player, at) => ({ token: tokenOf(req.payload.secret, { user: user.id, place: place.id, player, at }), player }) }
}

/** The check-ins and reviews an account has, by place: what its own pass says of each stamp. */
export async function reviewsBy(payload: Payload, author: number): Promise<{ place: number; stars: number | null; until: number | null }[]> {
  const { docs } = await payload.find({ collection: 'reviews', where: { and: [{ author: { equals: author } }, { hidden: { not_equals: true } }] }, limit: 0, pagination: false, depth: 0, select: { place: true, stars: true, visitUntil: true } })
  return docs.flatMap(({ place, stars, visitUntil }) => {
    const until = visitUntil ? Date.parse(visitUntil) : 0
    const open = until > Date.now() ? until : null
    return typeof place === 'number' && (stars || open) ? [{ place, stars: stars ?? null, until: open }] : []
  })
}

/** Refuses a name that's another player's: one with an account, or anyone who lives in a town on the map. */
async function refuseImitation(req: PayloadRequest, pen: string, mine: readonly string[]): Promise<void> {
  // No player's name is longer than 16, and one's own is one's own to sign with.
  const key = nameKey(pen)
  if (key.length > 16 || mine.some((name) => passesFor(pen, name))) return
  const { docs } = await req.payload.find({ collection: 'users', limit: 0, pagination: false, depth: 0, select: { minecraftName: true, bedrockName: true }, req })
  const accounts = docs.flatMap(({ minecraftName, bedrockName }) => [minecraftName, bedrockName])
  const taken =
    accounts.some((name) => name && passesFor(pen, name)) ||
    ((await worldTowns(req)) ?? []).some(({ ruler, people }) => (ruler !== null && passesFor(pen, ruler)) || people.some((name) => passesFor(pen, name)))
  if (taken) throw refuse('That’s another player’s name. Make one up.', 400, { field: 'pen' })
}

export async function doReview(req: PayloadRequest, id: number, act: ReviewAct, sent: Record<string, unknown>, read: Look = look): Promise<ReviewAnswer> {
  const { payload, user } = req
  if (!user) throw refuse('Sign in first.', 401)
  const names = actingNames(user)
  if (!names.length) {
    throw refuse(user.mapBarred ? 'An administrator has kept this account from the map.' : 'Only an account with a confirmed player can review a place.')
  }
  const doc = await payload.findByID({ collection: 'places', id, depth: 0, disableErrors: true, req })
  const place = doc && mapPlace(doc)
  if (!place) throw refuse('That place is no longer on the map.', 404)
  const row = await rowOf(req, id)
  if (act === 'mine') return { mine: await mineOf(req, row) }

  const company = (await companyOf(req, place)) ?? null
  const shown = () => reviewsOf(payload, place, company?.slug ?? null)

  if (act === 'reply' || act === 'unreply') {
    if (!mayReply(place, names, keptBy(company, user.id), company !== null && OWN.has(company.slug), user.role === 'admin')) throw refuse('Only whoever runs this place answers for it.')
    const about = Number(sent.review)
    const review = Number.isInteger(about) ? await payload.findByID({ collection: 'reviews', id: about, depth: 0, disableErrors: true, req }) : null
    if (!review?.stars || review.hidden || review.place !== id) throw refuse('That review is gone.', 404)
    // Taken down, it can't be written again or cleared away from under the admin who did.
    if (review.replyHidden) throw refuse('An administrator took your answer down.')
    if (act === 'unreply') {
      await payload.update({ collection: 'reviews', id: about, data: { reply: null, repliedBy: null, repliedAt: null }, depth: 0, req })
      return { reviews: await shown() }
    }
    const said = readReply(sent.words)
    if ('message' in said) throw refuse(said.message, 400, { field: 'reply' })
    await payload.update({ collection: 'reviews', id: about, data: { reply: said.words, repliedBy: user.id, repliedAt: review.reply ? review.repliedAt : new Date().toISOString() }, depth: 0, req })
    return { reviews: await shown() }
  }

  if (row?.hidden) throw refuse('An administrator took your review of this place down.')

  if (act === 'remove') {
    if (!row?.stars) throw refuse('You haven’t reviewed this place.', 404)
    // The check-in outlives the review, for another while it's good.
    if (row.visitUntil && Date.parse(row.visitUntil) > Date.now()) {
      const kept = await payload.update({ collection: 'reviews', id: row.id, data: { stars: null, words: null, pen: null, writtenAt: null, reply: null, repliedBy: null, repliedAt: null, replyHidden: false }, depth: 0, req })
      return { mine: await mineOf(req, kept), reviews: await shown() }
    }
    await payload.delete({ collection: 'reviews', id: row.id, depth: 0, req })
    return { mine: await mineOf(req, null), reviews: await shown() }
  }

  if (!isReviewable(place.category)) throw refuse('People’s homes aren’t reviewed.')
  if (isOwnPlace(place, names, keptBy(company, user.id))) throw refuse('This place is yours. Leave the reviews to your visitors.')

  if (act === 'stayed') {
    const stay = stayOf(payload.secret, sent.token)
    if (!stay || stay.user !== user.id || stay.place !== id || !names.includes(stay.player)) throw refuse('That check-in isn’t for this place. Start again.', 400, { over: true })
    const reading = await read()
    if (reading.offline) throw refuse('The Rulercraft map isn’t answering. Try again in a moment.', 503)
    const seen = reading.players.filter(({ name }) => name === stay.player)
    const here = seen.find(({ x, z }) => isAt(place, [x, z]))
    if (!here) throw refuse(seen.length ? 'You left before the minute was up. Come back and start again.' : 'The map can’t see you. Be online in the main world (not the Nether or the End), and not invisible or hidden from the map.', 409, { over: true })
    // By the map's own clock at both ends, so a map that has stopped moving proves nothing.
    const stayed = reading.at - stay.at
    if (stayed < STAY_MS - STAY_SLACK_MS) throw refuse('Not a whole minute yet. Stay a little longer.', 425)
    if (stayed > STAY_LONGEST_MS) throw refuse('That was too long ago. Start again.', 409, { over: true })
    const now = Date.now()
    // Check-ins nobody wrote anything after are cleared away as others are made: no schedule does it.
    await payload.delete({
      collection: 'reviews',
      where: {
        or: [
          { and: [{ stars: { exists: false } }, { hidden: { not_equals: true } }, { visitUntil: { less_than: new Date(now).toISOString() } }] },
          // And those of places gone for good.
          { place: { exists: false } },
        ],
      },
      depth: 0,
      req,
    })
    const visit = { player: here.name, visitUntil: new Date(now + VISIT_MS).toISOString() }
    const current = await rowOf(req, id)
    const saved = current
      ? await payload.update({ collection: 'reviews', id: current.id, data: visit, depth: 0, req })
      : await payload.create({ collection: 'reviews', data: { place: id, author: user.id, ...visit }, depth: 0, req })
    return { mine: await mineOf(req, saved) }
  }

  if (!row || (!row.stars && !(row.visitUntil && Date.parse(row.visitUntil) > Date.now()))) throw refuse('Check in at the place first.')
  const said = readReview(sent)
  if ('field' in said) throw refuse(said.message, 400, { field: said.field })
  const { review } = said
  if (review.pen && review.pen !== row.pen) await refuseImitation(req, review.pen, names)
  const saved = await payload.update({ collection: 'reviews', id: row.id, data: { ...review, writtenAt: row.writtenAt ?? new Date().toISOString() }, depth: 0, req })
  return { mine: await mineOf(req, saved), reviews: await shown() }
}
