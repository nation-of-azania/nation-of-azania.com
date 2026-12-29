import { isReserved, line, nameKey, prose } from '../business/rules'
import { inRing, type Point } from './geo'
import { PLACE_CATEGORIES, sellsWares, type PlaceCategory } from './registry'

/**
 * Reviews of places on Azeegle Maps, the parts the browser and the server
 * share. A visit begins with "I'm here", which stamps their Azeegle Pass
 * (src/lib/pass.ts). Whoever stays a minute from then on has checked in: the
 * server looks at the live map at both ends of it (src/lib/reviews.ts). Then
 * they give it one to five stars, and a few words if they like, under their
 * own name or a nickname, as long as it isn't another player's. Whoever runs
 * the place may answer each review once.
 *
 * A review is about what's on offer at that place and how the visit went,
 * never about how well it's built. Homes aren't reviewed. At Azeegle's own
 * places the words stay as written and the stars come out as five.
 * Pure; tested by `pnpm test:reviews`.
 */

export const STARS_MAX = 5
export const REVIEW_MAX = 300
export const PEN_MAX = 30
/** What whoever runs the place answers a review with, at most. */
export const REPLY_MAX = 300
/** What a review without a name is signed. */
export const NO_PEN = 'A visitor'
/** Ratings it takes before an average shows. */
export const AVERAGE_FROM = 3
/** The newest so many are sent with a place's page. */
export const SHOWN_MAX = 30

/** How long a check-in takes, how much the server lets off for the map's own pace, and how late it may be finished. */
export const STAY_MS = 60_000
export const STAY_SLACK_MS = 5_000
export const STAY_LONGEST_MS = 10 * 60_000
/** How long a check-in is good for. */
export const VISIT_MS = 7 * 86_400_000

/** How far from the pin still counts as there, for a place without an outline; and how far outside one with, in blocks. */
export const NEAR_PIN = 30
export const NEAR_OUTLINE = 4

const HOMES: readonly PlaceCategory[] = ['residence', 'district']
export const isReviewable = (category: PlaceCategory): boolean => !HOMES.includes(category)

/** What a review of a place of this kind is about, asked where it's written. */
export function reviewAbout(category: PlaceCategory): string {
  const { group } = PLACE_CATEGORIES[category]
  if (category === 'danger') return 'What’s the danger, and did you come out of it all right?'
  if (sellsWares(category)) return 'What did you get here, and was it any good? How were you served?'
  if (group === 'stay') return 'How was your stay? The welcome, the bed, the breakfast.'
  if (group === 'civic' || group === 'learning' || category === 'bank') return 'What did you come here for, and how were you helped?'
  if (group === 'transport') return 'Did it get you where you were going?'
  if (group === 'industry') return 'What do they make or do here, and how did it go?'
  return 'What is there to do here, and how was your visit?'
}
/** What it isn't about, said beside it every time. */
export const REVIEW_RULE = 'This is about what this place offers and how your visit went, not about how it’s built.'

const toSegment = ([x, z]: Point, [ax, az]: Point, [bx, bz]: Point): number => {
  const [dx, dz] = [bx - ax, bz - az]
  const length = dx * dx + dz * dz
  const along = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0
  return Math.hypot(x - ax - along * dx, z - az - along * dz)
}

/** Whether someone standing at `at` is at the place, whatever the height. */
export function isAt(place: { point: Point; outline: Point[] | null }, at: Point): boolean {
  const ring = place.outline
  if (!ring || ring.length < 3) return Math.hypot(at[0] - place.point[0], at[1] - place.point[1]) <= NEAR_PIN
  return inRing(at, ring) || ring.some((point, index) => toSegment(at, point, ring[(index + 1) % ring.length]) <= NEAR_OUTLINE)
}

/** Whether the place is the asker's own: they run it, or keep the company it belongs to. */
export const isOwnPlace = (place: { owner: string | null; company: number | null }, names: readonly string[], keeps: readonly number[]): boolean =>
  names.some((name) => name.toLowerCase() === place.owner?.toLowerCase()) || (place.company !== null && keeps.includes(place.company))

/** Whether they answer for the place: whoever runs it, or keeps its company; at Azeegle's own places, an admin. */
export const mayReply = (place: { owner: string | null; company: number | null }, names: readonly string[], keeps: readonly number[], azeegles: boolean, admin: boolean): boolean =>
  isOwnPlace(place, names, keeps) || (azeegles && admin)

/** An answer as it'll be kept, or what's wrong with it. */
export function readReply(sent: unknown): { words: string } | { message: string } {
  const words = prose(sent)
  if (!words) return { message: 'Write something first.' }
  return words.length > REPLY_MAX ? { message: `At most ${REPLY_MAX} characters.` } : { words }
}

export type ReviewWords = { stars: number; words: string | null; pen: string | null }

/** The review as it'll be kept, or the first thing wrong with it. */
export function readReview(sent: Record<string, unknown>): { review: ReviewWords } | { field: keyof ReviewWords; message: string } {
  const { stars } = sent
  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > STARS_MAX) return { field: 'stars', message: 'Give it one to five stars.' }
  const words = prose(sent.words)
  if (words.length > REVIEW_MAX) return { field: 'words', message: `At most ${REVIEW_MAX} characters.` }
  const pen = line(sent.pen)
  if (pen.length > PEN_MAX) return { field: 'pen', message: `At most ${PEN_MAX} characters.` }
  if (pen && !nameKey(pen)) return { field: 'pen', message: 'A name needs letters or numbers.' }
  if (isReserved(pen)) return { field: 'pen', message: 'That would pass for Azeegle or the Government. Choose another name.' }
  return { review: { stars, words: words || null, pen: pen || null } }
}

/** Whether a name could be read as this player's, however it's spaced or cased. */
export const passesFor = (pen: string, player: string): boolean => nameKey(pen) !== '' && nameKey(pen) === nameKey(player)

/**
 * A review as readers see it: the month and no closer, since the live map
 * shows everyone who was where when. `by` is the player, for one signed with
 * their own name, and whether they show their Azeegle Pass; null under a
 * nickname. `reply` is the place's answer.
 */
export type ShownReview = {
  id: number
  stars: number
  words: string | null
  pen: string
  month: string
  by: { name: string; pass: boolean } | null
  reply: { words: string; month: string } | null
}
export type PlaceReviews = {
  /** When this was read, in ms: of two, the browser shows the later. */
  at: number
  count: number
  /** To one decimal; null until there are AVERAGE_FROM. */
  average: number | null
  /** The newest first. */
  reviews: ShownReview[]
  /** One of Azeegle's own places. */
  azeegles: boolean
}

type Kept = {
  id: number
  stars?: number | null
  words?: string | null
  pen?: string | null
  player?: string | null
  writtenAt?: string | null
  reply?: string | null
  repliedAt?: string | null
  replyHidden?: boolean | null
}

/** Whether it's signed with the writer's own name, however they spelled it. */
export const isSelfSigned = ({ pen, player }: Pick<Kept, 'pen' | 'player'>): boolean => Boolean(pen && player && passesFor(pen, player))

/** `showing`: the reviews, by id, whose writers show their pass. */
export function showReviews(kept: Kept[], azeegles: boolean, at: number, showing: ReadonlySet<number> = new Set()): PlaceReviews {
  const rated = kept.flatMap((row) => {
    const { id, stars, words, pen, player, writtenAt, reply, repliedAt, replyHidden } = row
    if (!stars || !writtenAt) return []
    const by = isSelfSigned(row) ? { name: player!, pass: showing.has(id) } : null
    const answer = reply && repliedAt && !replyHidden ? { words: reply, month: repliedAt.slice(0, 7) } : null
    return [{ id, stars: azeegles ? STARS_MAX : stars, words: words || null, pen: by?.name ?? (pen || NO_PEN), by, reply: answer, writtenAt }]
  })
  rated.sort((a, b) => b.writtenAt.localeCompare(a.writtenAt))
  const mean = rated.reduce((sum, { stars }) => sum + stars, 0) / rated.length
  return {
    at,
    count: rated.length,
    average: azeegles ? STARS_MAX : rated.length >= AVERAGE_FROM ? Math.round(mean * 10) / 10 : null,
    reviews: rated.slice(0, SHOWN_MAX).map(({ writtenAt, ...review }) => ({ ...review, month: writtenAt.slice(0, 7) })),
    azeegles,
  }
}

/** What the asker has here: a check-in that's still good, their review, and the name they last signed with. */
export type MyReview = {
  /** Until when they may write one, in ms; null without a check-in. */
  visitUntil: number | null
  review: ReviewWords | null
  /** An admin took it down: it can't be changed. */
  hidden: boolean
  pen: string | null
  /** The player they checked in as: the name it can be signed with as their own. Null without a check-in. */
  player: string | null
}

export type ReviewAct = 'mine' | 'stayed' | 'write' | 'remove' | 'reply' | 'unreply'
export const REVIEW_ACTS: readonly ReviewAct[] = ['mine', 'stayed', 'write', 'remove', 'reply', 'unreply']
export const REVIEWS_ACT_PATH = '/maps/reviews'

/**
 * What /maps/reviews answers, POSTed { place, act, … }:
 * - 'mine': `mine`;
 * - 'stayed' { token }: `mine`, checked in. The token is the one the stamp's
 *   press answered with (src/pass/pass.ts → PassAnswer), shown back STAY_MS later;
 * - 'write' { stars, words, pen } and 'remove': `mine`, and the place's reviews as they now are;
 * - 'reply' { review, words } and 'unreply' { review }, for whoever runs the place: the reviews as they now are.
 * Refused, it's { message, field?, over? }: `over` when the stay has to start again.
 */
export type ReviewAnswer = {
  mine?: MyReview
  reviews?: PlaceReviews
}

/** A minute's stay that has begun: what the server saw as they pressed, signed, to be shown back to it. */
export type StayBegun = { token: string; player: string }
