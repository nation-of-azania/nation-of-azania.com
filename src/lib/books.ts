import type { Payload, PayloadRequest } from 'payload'

import type { MapPlace } from '../maps/data'
import { booksOf, madeId, progressOf, readStops, type HeldBook, type MadeBook, type StampBook } from '../pass/books'
import type { CompanyBook, HeldBook as HeldRow } from '../payload-types'

/**
 * The stamp books (src/pass/books.ts) as they're read, handed out and
 * sealed: all of it as someone presses at a place (./pass.ts), in a few
 * small reads. Nothing watches for them in between.
 */

const ALL = { limit: 0, pagination: false as const, depth: 0 }
const idOf = (value: number | { id: number } | null | undefined): number | null => (value == null ? null : typeof value === 'number' ? value : value.id)

/** The books people see: Azeegle Pass's own and the companies', without drafts, those that are down and those of struck companies. */
export async function madeBooks(payload: Payload, req?: PayloadRequest): Promise<MadeBook[]> {
  const { docs } = await payload.find({ collection: 'company-books', where: { state: { in: ['out', 'withdrawn'] } }, sort: 'name', ...ALL, req })
  if (!docs.length) return []
  const ids = [...new Set(docs.flatMap(({ company }) => idOf(company) ?? []))]
  const companies = ids.length
    ? (await payload.find({ collection: 'companies', where: { and: [{ id: { in: ids } }, { state: { in: ['registered', 'closed'] } }] }, ...ALL, select: { name: true, slug: true, state: true }, req })).docs
    : []
  const byId = new Map(companies.map((company) => [company.id, company]))
  return docs.flatMap((book) => {
    const of = idOf(book.company)
    if (of === null) return [madeOf(book, null)]
    const company = byId.get(of)
    return company ? [madeOf(book, company)] : []
  })
}

const madeOf = (book: CompanyBook, company: { id: number; name: string; slug: string; state: string } | null): MadeBook => ({
  id: book.id,
  name: book.name,
  blurb: book.blurb || null,
  cover: { awning: book.awning, sign: book.sign },
  company: company && { id: company.id, name: company.name, slug: company.slug },
  start: idOf(book.start),
  places: readStops(book.places),
  out: book.state === 'out' && (!company || company.state === 'registered'),
})

/** Every book there is, by the map as it stands: what the pages work out from the map's data they've read already (./passPages.ts). */
async function allBooks(req: PayloadRequest): Promise<StampBook[]> {
  const { payload } = req
  const [places, made] = await Promise.all([
    payload.find({ collection: 'places', sort: 'name', ...ALL, select: { category: true, town: true, underConstruction: true }, req }),
    madeBooks(payload, req),
  ])
  return booksOf(
    places.docs.map(({ id, category, town, underConstruction }) => ({ id, category: category as MapPlace['category'], town: idOf(town), underConstruction: underConstruction === true })),
    made,
  )
}

const heldOf = ({ key, name, on, sealedOn, number }: HeldRow): HeldBook => ({ key, name, on, seal: sealedOn ? { on: sealedOn, number: number ?? 0 } : null })
const rowsOf = (payload: Payload, holder: number, req?: PayloadRequest): Promise<HeldRow[]> =>
  payload.find({ collection: 'held-books', where: { holder: { equals: holder } }, sort: 'id', ...ALL, req }).then(({ docs }) => docs)

/** The books in someone's pass, as they were picked up. One an admin took down isn't among them. */
export async function heldBooks(payload: Payload, holder: number): Promise<HeldBook[]> {
  const held = (await rowsOf(payload, holder)).map(heldOf)
  const made = held.flatMap(({ key }) => madeId(key) ?? [])
  if (!made.length) return held
  const { docs } = await payload.find({ collection: 'company-books', where: { and: [{ id: { in: made } }, { or: [{ state: { equals: 'down' } }, { 'company.state': { equals: 'struck' } }] }] }, ...ALL, select: {} })
  const down = new Set(docs.map(({ id }) => id))
  return held.filter(({ key }) => !down.has(madeId(key) ?? -1))
}

/**
 * Takes books out of a pass: one put down, or all of a closed account's. A
 * sealed one leaves its number behind, on a row that says nothing of who
 * or when, so no number is ever given out twice.
 */
export async function letGo(req: PayloadRequest, holder: number, key?: string): Promise<number> {
  const theirs = { holder: { equals: holder }, ...(key === undefined ? {} : { key: { equals: key } }) }
  const sealed = await req.payload.update({ collection: 'held-books', where: { ...theirs, number: { exists: true } }, data: { holder: null, on: '-', sealedOn: null }, depth: 0, req })
  const open = await req.payload.delete({ collection: 'held-books', where: theirs, depth: 0, req })
  return sealed.docs.length + open.docs.length
}

export type Shelf = {
  /** The books they had as they pressed. */
  held: HeldBook[]
  /** The books they could pick up at this place now. */
  toGet: StampBook[]
  /** Hands those over, and seals every book of theirs that's full by now. Only for someone who's there. */
  settle: (day: string) => Promise<{ got: HeldBook[]; sealed: HeldBook[] }>
}

/** Someone's books, as they press at a place. */
export async function shelfAt(req: PayloadRequest, holder: number, place: number): Promise<Shelf> {
  const { payload } = req
  const [books, held] = await Promise.all([allBooks(req), rowsOf(payload, holder, req)])
  const has = new Set(held.map(({ key }) => key))
  const toGet = books.filter((book) => book.out && book.starts.includes(place) && !has.has(book.key))
  const there = new Set(books.map(({ key }) => key))
  return {
    // Those the map still has: whether another was taken down is for the pass itself to ask (heldBooks).
    held: held.filter(({ key }) => there.has(key)).map(heldOf),
    toGet,
    settle: async (day) => {
      const got: HeldRow[] = []
      for (const { key, name } of toGet) {
        // Pressed twice at once, the other press has it already: not in the request's transaction, which that would break.
        const row = await payload.create({ collection: 'held-books', data: { holder, key, name, on: day }, depth: 0 }).catch(() => null)
        if (row) got.push(row)
      }
      const open = [...held, ...got].filter(({ sealedOn }) => !sealedOn)
      const sealed: HeldBook[] = []
      if (open.length) {
        const { docs } = await payload.find({ collection: 'stamps', where: { and: [{ holder: { equals: holder } }, { place: { exists: true } }] }, ...ALL, select: { place: true }, req })
        const stamps = docs.map((stamp) => ({ place: idOf(stamp.place) }))
        const byKey = new Map(books.map((book) => [book.key, book]))
        for (const row of open) {
          const book = byKey.get(row.key)
          if (!book || !progressOf(book, stamps).full) continue
          const last = await payload.find({ collection: 'held-books', where: { and: [{ key: { equals: row.key } }, { number: { exists: true } }] }, sort: '-number', ...ALL, limit: 1, select: { number: true }, req })
          sealed.push(heldOf(await payload.update({ collection: 'held-books', id: row.id, data: { sealedOn: day, number: (last.docs[0]?.number ?? 0) + 1 }, depth: 0, req })))
        }
      }
      const now = new Map(sealed.map((book) => [book.key, book]))
      return { got: got.map((row) => now.get(row.key) ?? heldOf(row)), sealed }
    },
  }
}

export type BookCounts = { held: number; sealed: number; /** The number the next to fill it gets. */ next: number }
/** How many have a book, and how many have filled it: read as its page is made. */
export async function bookCounts(payload: Payload, key: string): Promise<BookCounts> {
  const { docs } = await payload.find({ collection: 'held-books', where: { key: { equals: key } }, ...ALL, select: { holder: true, sealedOn: true, number: true } })
  const held = docs.filter(({ holder }) => holder != null)
  return { held: held.length, sealed: held.filter(({ sealedOn }) => sealedOn).length, next: docs.reduce((most, { number }) => Math.max(most, number ?? 0), 0) + 1 }
}
