import type { Company, CompanyBook } from '../payload-types'

import { isReserved } from '../business/rules'
import { spoken } from '../maps/data'
import { BOOK_MOST, BOOKS_MAX, OWN_MOST, readBook, readStops, type BookAct, type BookState } from '../pass/books'
import { isStampable } from '../pass/pass'

import { idOf, kept, refuse, type Answer, type Known, type Sent } from './business'

/**
 * What is done with stamp books at the desk (src/pass/books.ts), each a
 * request to /business/act like the rest of the desk's: by a company's
 * keeper with its own, and by admins with Azeegle Pass's, which belong to no
 * company. A book's places are any on the map that have a stamp, whoever's
 * they are; it's picked up at one of them, or at a place of the company's
 * own, and one of Azeegle Pass's wherever admins say. Nobody sees a draft
 * but its maker, until it's given out. Whoever
 * holds one keeps it: a book that's withdrawn can still be filled, and one
 * that anybody has can't be thrown away. An admin may take one down
 * (src/collections/Books.ts), and then nobody sees it.
 */

const said = (company: Company | null, id: number | null): Answer => ({ company: company && { id: company.id, slug: company.slug, state: company.state }, book: id })

/** Azeegle Pass's own books are the admins'. */
const ours = ({ admin }: Known): null => {
  if (!admin) throw refuse('Azeegle Pass’s own books are put together by its admins.')
  return null
}

/** The words of a book, its places looked up on the map. */
async function wordsFor(asker: Known, company: Company | null, sent: Sent, before?: CompanyBook) {
  const read = readBook(sent, company ? BOOK_MOST : OWN_MOST)
  if ('field' in read) throw refuse(read.message, 400, read.field)
  const { words } = read
  if (!asker.admin && words.name !== before?.name && isReserved(words.name)) throw refuse('That title would pass for Azeegle’s or the Government’s own. Choose another.', 400, 'name')
  const { docs } = await asker.req.payload.find({
    collection: 'places',
    where: { id: { in: [...words.places, words.start] } },
    limit: 0,
    pagination: false,
    depth: 0,
    select: { name: true, category: true, company: true },
    overrideAccess: true,
    req: asker.req,
  })
  const byId = new Map(docs.map((place) => [place.id, place]))
  for (const id of new Set([...words.places, words.start])) {
    const place = byId.get(id)
    const field = words.places.includes(id) ? 'places' : 'start'
    if (!place) throw refuse('One of its places is no longer on the map. Take it out and save again.', 409, field)
    if (!isStampable(place.category)) throw refuse(`${spoken(place.name)} is someone’s home, and homes have no stamp.`, 400, field)
  }
  if (company && !words.places.includes(words.start) && idOf(byId.get(words.start)?.company) !== company.id) throw refuse('It’s picked up at one of its places, or at a place of the company’s own.', 400, 'start')
  return words
}

export async function doBook(asker: Known, act: BookAct, sent: Sent): Promise<Answer> {
  const { req, admin } = asker
  const { payload } = req
  const options = { collection: 'company-books', depth: 0, overrideAccess: true, req } as const
  if (act === 'make-book') {
    const company = sent.id == null ? ours(asker) : await kept(asker, sent.id)
    if (company && company.state !== 'registered') throw refuse('Reopen the company before it gives out books.', 409)
    const words = await wordsFor(asker, company, sent)
    if (company && !admin && (await payload.count({ ...options, where: { company: { equals: company.id } } })).totalDocs >= BOOKS_MAX) throw refuse(`A company has at most ${BOOKS_MAX} books at a time.`, 429)
    return said(company, (await payload.create({ ...options, data: { ...words, company: company?.id ?? null, state: sent.draft === true ? 'draft' : 'out' } })).id)
  }

  const id = Number(sent.book)
  const book = Number.isInteger(id) ? await payload.findByID({ ...options, id, disableErrors: true }) : null
  if (!book) throw refuse('That book isn’t there any more.', 404)
  const of = idOf(book.company)
  const company = of === null ? ours(asker) : await kept(asker, of)
  if (book.state === 'down' && !admin) throw refuse('The Government has taken this book down.')
  if (act === 'discard-book') {
    if ((await payload.count({ collection: 'held-books', where: { key: { equals: `book-${id}` }, holder: { exists: true } }, overrideAccess: true, req })).totalDocs) throw refuse('Someone has it in their pass already. Withdraw it, and it isn’t given out any more.', 409)
    await payload.delete({ ...options, id })
    return said(company, null)
  }
  if (act === 'withdraw-book' && book.state !== 'out') throw refuse('It isn’t given out as it is.', 409)
  if (act === 'change-book') await payload.update({ ...options, id, data: { ...(await wordsFor(asker, company, sent, book)), ...(sent.give === true && book.state === 'draft' ? { state: 'out' as const } : {}) } })
  else await payload.update({ ...options, id, data: { state: act === 'withdraw-book' ? 'withdrawn' : 'out' } })
  return said(company, id)
}

/** A book as its maker has it on the desk. */
export type DeskBook = { id: number; name: string; blurb: string | null; awning: CompanyBook['awning']; sign: CompanyBook['sign']; state: BookState; start: number | null; places: number[]; /** How many have it, and how many have filled it. */ held: number; sealed: number }

export const deskBook = (book: CompanyBook, held: readonly { key: string; sealedOn?: string | null }[]): DeskBook => {
  const theirs = held.filter(({ key }) => key === `book-${book.id}`)
  return {
    id: book.id,
    name: book.name,
    blurb: book.blurb || null,
    awning: book.awning,
    sign: book.sign,
    state: book.state,
    start: idOf(book.start),
    places: readStops(book.places),
    held: theirs.length,
    sealed: theirs.filter(({ sealedOn }) => sealedOn).length,
  }
}
