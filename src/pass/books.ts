import { AWNINGS, isAwning, isSign, line, NAME_MAX, nameKey, prose, SIGNS, type Awning, type Sign } from '../business/rules'
import type { MapPlace } from '../maps/data'
import type { PlaceCategory } from '../maps/registry'

import { isStampable, PASS_PATH, type Stamp } from './pass'

/**
 * The stamp books of Azeegle Pass: a run of places to collect the stamps of.
 * A book is picked up by visiting where it's given out, with the same press
 * that stamps the pass. The stamps made at its places go into it from then
 * on, and the ones they had already with them. Once it's full it gets its
 * seal, for good: a place that's added later opens it again and takes
 * nothing back.
 *
 * Every town of Azania with enough places has a book, given out at its town
 * hall, and so has every one of THEMES, given out at any of its places. The
 * rest are tours that companies put together (src/collections/Books.ts;
 * written at their desk, src/lib/companyBooks.ts). Pure; tested by `pnpm test:books`.
 */

/** The fewest places that make a book, and the most in a company's. */
export const BOOK_LEAST = 3
export const BOOK_MOST = 20
/** Books a company may have at a time. */
export const BOOKS_MAX = 5
export const TITLE_MAX = NAME_MAX
export const BLURB_MAX = 240

/** Books of one kind of place, wherever in Azania it is. A stargate is as often on the map as the Nether portal it is, so the two are one kind here. */
export const THEMES: Record<string, { name: string; categories: readonly PlaceCategory[] }> = {
  stargates: { name: 'Stargates', categories: ['stargate', 'portal'] },
}

export type StampBook = {
  /** "town-12", a theme's own, or "book-7" for a company's. */
  key: string
  kind: 'town' | 'theme' | 'company'
  name: string
  blurb: string | null
  /** Whose it is, and its cover, for a company's; null for the others, whose looks are their own. */
  company: { id: number; name: string; slug: string } | null
  cover: { awning: Awning; sign: Sign } | null
  /** Whether it's given out now. Whoever has it keeps it, and may still fill it. */
  out: boolean
  /** Where it's picked up: at any of these, by id. */
  starts: number[]
  /** Its places, by id, in its order. */
  places: number[]
  /** Those of them that aren't finished yet: missing from no book, and counted for whoever stamped them. */
  building: number[]
}

/** A company's book as it's kept. */
export type MadeBook = {
  id: number
  name: string
  blurb: string | null
  cover: { awning: Awning; sign: Sign }
  company: { id: number; name: string; slug: string }
  start: number | null
  places: number[]
  /** Its maker gives it out, and the company is in business. */
  out: boolean
}

type BookPlace = Pick<MapPlace, 'id' | 'category' | 'town' | 'underConstruction'>

/** Every book there is, as the map stands: the towns' first, by name, then the themes', then the companies'. */
export function booksOf(places: readonly BookPlace[], towns: readonly { id: number; name: string }[], made: readonly MadeBook[]): StampBook[] {
  const open = places.filter(({ category }) => isStampable(category))
  const book = (of: BookPlace[], starts: BookPlace[], rest: Pick<StampBook, 'key' | 'kind' | 'name' | 'blurb' | 'company' | 'cover'>, given = true): StampBook => {
    const building = of.filter(({ underConstruction }) => underConstruction).map(({ id }) => id)
    const from = starts.filter(({ underConstruction }) => !underConstruction).map(({ id }) => id)
    return { ...rest, out: given && from.length > 0 && of.length - building.length >= BOOK_LEAST, starts: from, places: of.map(({ id }) => id), building }
  }
  const plain = { blurb: null, company: null, cover: null }
  const byId = new Map(open.map((place) => [place.id, place]))
  const known = (ids: readonly (number | null)[]) => ids.flatMap((id) => byId.get(id ?? -1) ?? [])
  return [
    ...towns
      .map(({ id, name }) => ({ id, name: name.replace(/_/g, ' ') }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))
      .flatMap(({ id, name }) => {
        const of = open.filter(({ town }) => town === id)
        const halls = of.filter(({ category, underConstruction }) => category === 'townhall' && !underConstruction)
        return of.length ? [book(of, halls.length ? halls : of, { key: `town-${id}`, kind: 'town', name, ...plain })] : []
      }),
    ...Object.entries(THEMES).flatMap(([key, { name, categories }]) => {
      const of = open.filter(({ category }) => categories.includes(category))
      return of.length ? [book(of, of, { key, kind: 'theme', name, ...plain })] : []
    }),
    ...made.map(({ id, name, blurb, cover, company, start, places: stops, out }) => book(known(stops), known([start]), { key: `book-${id}`, kind: 'company', name, blurb, company, cover }, out)),
  ]
}

/** What a place has to do with the books: the ones given out there now, and the others it has a page in. */
export const booksAt = (books: readonly StampBook[], place: number): { given: StampBook[]; within: StampBook[] } => ({
  given: books.filter((book) => book.out && book.starts.includes(place)),
  within: books.filter((book) => book.out && !book.starts.includes(place) && book.places.includes(place)),
})

/** How far someone is with a book: its places as they count for them, those they have, and whether that's all. */
export function progressOf(book: Pick<StampBook, 'places' | 'building'>, stamps: readonly Pick<Stamp, 'place'>[]): { places: number[]; stamped: number[]; full: boolean } {
  const have = new Set(stamps.map(({ place }) => place))
  const places = book.places.filter((id) => have.has(id) || !book.building.includes(id))
  const stamped = places.filter((id) => have.has(id))
  return { places, stamped, full: places.length >= BOOK_LEAST && stamped.length === places.length }
}

/** A book in someone's pass. */
export type HeldBook = {
  key: string
  /** Its name on the day: what's left of one whose town or tour is gone. */
  name: string
  /** The day they picked it up. */
  on: string
  /** Its seal: the day it was full, and its number, 1 for the first pass to fill the book. Null until then. */
  seal: { on: string; number: number } | null
}
/** A book in a pass that's shown: months and no closer, as its stamps have them. */
export type ShownBook = { key: string; name: string; seal: { month: string; number: number } | null }
export const showBooks = (held: readonly HeldBook[]): ShownBook[] => held.map(({ key, name, seal }) => ({ key, name, seal: seal && { month: seal.on.slice(0, 7), number: seal.number } }))

export const bookHref = (key: string): string => `${PASS_PATH}/books/${encodeURIComponent(key)}`
/** The id of a company's book, by its key; null for the others. */
export const madeId = (key: string): number | null => (/^book-\d+$/.test(key) ? Number(key.slice(5)) : null)

// ── What a company writes ────────────────────────────────────────────────────

/** `out`: given out; `withdrawn`: not any more, by its keeper; `down`: taken away by an admin, and nobody sees it. */
export const BOOK_STATES = ['out', 'withdrawn', 'down'] as const
export type BookState = (typeof BOOK_STATES)[number]

/** Its title inside a sentence, "the … book" or "your … book": one that begins with "The" leaves that to the sentence. */
export const saidName = (name: string): string => name.replace(/^the\s+(?=\S)/i, '')

/** What its keeper does with one, at the desk. */
export type BookAct = 'make-book' | 'change-book' | 'withdraw-book' | 'reissue-book' | 'discard-book'
export const BOOK_ACTS: readonly BookAct[] = ['make-book', 'change-book', 'withdraw-book', 'reissue-book', 'discard-book']

export type BookWords = { name: string; blurb: string | null; awning: Awning; sign: Sign; start: number; places: number[] }

const isId = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0

/** The places as kept, in their order, each once. */
export const readStops = (value: unknown): number[] => (Array.isArray(value) ? [...new Set(value.filter(isId))] : [])

/** The first thing wrong with a book as its company wrote it, by its field, or the book as it'll be kept. */
export function readBook(sent: Record<string, unknown>): { words: BookWords } | { field: keyof BookWords; message: string } {
  const name = line(sent.name)
  if (name.length < 3 || !nameKey(name)) return { field: 'name', message: 'A book’s title has at least three characters.' }
  if (name.length > TITLE_MAX) return { field: 'name', message: `A book’s title has at most ${TITLE_MAX} characters.` }
  const blurb = prose(sent.blurb)
  if (blurb.length > BLURB_MAX) return { field: 'blurb', message: `At most ${BLURB_MAX} characters.` }
  if (!isAwning(sent.awning)) return { field: 'awning', message: `Choose a colour for its cover: ${Object.values(AWNINGS).join(', ')}.` }
  if (!isSign(sent.sign)) return { field: 'sign', message: `Choose what’s on its cover: ${Object.values(SIGNS).join(', ')}.` }
  const places = readStops(sent.places)
  if (places.length < BOOK_LEAST) return { field: 'places', message: `A book has at least ${BOOK_LEAST} places.` }
  if (places.length > BOOK_MOST) return { field: 'places', message: `A book has at most ${BOOK_MOST} places.` }
  if (!isId(sent.start)) return { field: 'start', message: 'Say where it’s picked up.' }
  return { words: { name, blurb: blurb || null, awning: sent.awning, sign: sent.sign, start: sent.start, places } }
}
