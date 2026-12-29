import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { companyHref } from '@/business/rules'
import { AZEEGLE_THEME } from '@/components/azeegle/brand'
import { BookLeaf, OwnCover } from '@/components/pass/BookLeaf'
import { passMeta } from '@/components/pass/meta'
import { PassShell } from '@/components/pass/Shell'
import type { BookCounts } from '@/lib/books'
import { getBookCounts, getPassPlaces } from '@/lib/passPages'
import { placeHref } from '@/maps/url'
import { bookHref, BOOK_LEAST, type StampBook } from '@/pass/books'
import { PASS_PATH, type PassPlace } from '@/pass/pass'

/**
 * A stamp book's own page: what it is, whose, where it's picked up, and its
 * places in order, each an empty space waiting for a stamp. The same for
 * everyone and cached, made on its first visit and again when a book or a
 * place of one changes (src/lib/remakeBooks.ts), every hour at most
 * otherwise. Whoever holds the book sees their own stamps in the spaces,
 * from what their browser kept (src/components/pass/BookLeaf.tsx): no
 * request for it.
 */
export const revalidate = 3600
export const generateStaticParams = () => []
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

type Props = { params: Promise<{ key: string }> }

const find = async (key: string) => {
  const { books, places } = await getPassPlaces()
  const book = books.find((candidate) => candidate.key === decodeURIComponent(key))
  return book ? { book, places } : null
}

const count = (n: number, one: string, more = `${one}s`) => `${n === 1 ? 'one' : n.toLocaleString('en-GB')} ${n === 1 ? one : more}`
const Count = (n: number, one: string, more?: string) => count(n, one, more).replace(/^o/, 'O')

/** What a book is, in a sentence, where its maker wrote none. */
function about(book: StampBook, n: number): string {
  if (book.kind === 'town') return `Every place in ${book.name} that has a stamp: ${count(n, 'place')} just now. Towns grow, and so does the book.`
  if (book.key === 'portals') return `Every Nether portal on the map of Azania, ${count(n, 'portal')} just now. The quick way round, taken the slow way.`
  if (book.key === 'stargates') return `Every stargate on the map of Azania, ${count(n, 'gate')} just now. You arrive at once. Collecting them takes longer.`
  if (book.kind === 'theme') return `${book.name}, wherever in Azania they are: ${count(n, 'place')} just now.`
  return `A tour of ${count(book.places.length, 'place')}, put together by ${book.company?.name ?? 'a company'}.`
}

const kindOf = (book: StampBook) => (book.kind === 'town' ? 'A town’s book' : book.kind === 'theme' ? 'A theme book' : 'A company’s tour')

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find((await params).key)
  if (!found) return { title: { absolute: 'No such book · Azeegle Pass' }, robots: { index: false } }
  const { book } = found
  return passMeta({
    title: `${book.name} · A stamp book of Azeegle Pass`,
    description: `${book.blurb ?? about(book, book.places.length)} ${book.out ? 'Pick it up in the game, fill it with stamps, and it’s sealed with a number.' : 'A stamp book of Azeegle Pass.'} Part of the game on Rulercraft.`,
    path: bookHref(book.key),
    index: book.out,
  })
}

/** How many have it and have filled it: numbers, never who. Nothing where there's nothing good to say. */
function tally(book: StampBook, { held, sealed, next }: BookCounts): string | null {
  if (!held) return book.out ? (next === 1 ? 'Nobody has picked it up yet. No. 1 is still to be had.' : `Nobody has it just now. The next to fill it gets No. ${next.toLocaleString('en-GB')}.`) : null
  const have = `${Count(held, 'pass', 'passes')} ${held === 1 ? 'has' : 'have'} it`
  if (!sealed) return `${have}. ${held === 1 ? 'It isn’t' : 'None is'} full yet, so No. ${next.toLocaleString('en-GB')} is still to be had.`
  return `${have}, and ${sealed === 1 ? 'one is' : `${sealed.toLocaleString('en-GB')} are`} full and sealed. The next to fill it gets No. ${next.toLocaleString('en-GB')}.`
}

const LINK = 'font-semibold text-azeegle-sea underline decoration-azeegle-shoal decoration-2 underline-offset-4 hover:text-azeegle-deep'
const PRESS =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-azeegle-sea bg-azeegle-sea px-5 py-1.5 text-center font-azeegle text-[1.0625rem] font-medium text-white transition-colors hover:border-azeegle-deep hover:bg-azeegle-deep'

/** Where it's handed over: the one place, a few by name, or any of its own. */
function PickUp({ book, places }: { book: StampBook; places: Map<number, PassPlace> }) {
  const starts = book.starts.flatMap((id) => places.get(id) ?? [])
  if (!book.out || !starts.length) {
    return (
      <div className="mt-5 max-w-xl rounded-xl border-2 border-dashed border-azeegle-ink/40 bg-white/70 px-4 py-3 leading-relaxed">
        {book.kind === 'company' ? (
          <>
            <strong className="font-semibold">It isn’t given out just now.</strong> Whoever has it keeps it, and can still fill it and have it sealed.
          </>
        ) : (
          <>
            <strong className="font-semibold">It isn’t given out yet.</strong> A book needs {BOOK_LEAST} finished places, and this has {count(book.places.length - book.building.length, 'place')}. We’re as impatient as you
            are.
          </>
        )}
      </div>
    )
  }
  const anywhere = starts.length > 1 && starts.length === book.places.length - book.building.length
  const named = starts.slice(0, 3)
  return (
    <div className="mt-5 max-w-xl">
      <p className="text-lg leading-relaxed [overflow-wrap:anywhere]">
        <strong className="font-semibold">Picked up</strong>{' '}
        {anywhere ? (
          'at any of its places: the first one you stamp hands it over.'
        ) : (
          <>
            at{' '}
            {named.map((place, index) => (
              <span key={place.id}>
                {index ? (index === named.length - 1 && starts.length <= 3 ? ' or ' : ', ') : ''}
                <Link className={LINK} href={placeHref(place.id)} prefetch={false}>
                  {place.name}
                </Link>
              </span>
            ))}
            {starts.length > 3 ? ` or ${count(starts.length - 3, 'other place')}` : ''}
            {starts.length === 1 && starts[0].townName ? ` in ${starts[0].townName}` : ''}.
          </>
        )}{' '}
        Stand there in the game and press “I’m here”.
      </p>
      <p className="mt-4">
        <Link className={PRESS} href={placeHref(starts[0].id)} prefetch={false}>
          {anywhere ? 'Find one on the map' : 'Show it on the map'} <span aria-hidden="true">→</span>
        </Link>
      </p>
    </div>
  )
}

const HOW = [
  { title: 'Pick it up', text: 'Stand where it’s given out and press “I’m here”. The same press that stamps your pass hands you the book. No queue, no form.' },
  { title: 'Fill it', text: 'Its places’ stamps go in as you make them, in any order you like. The ones you had already are in from the start.' },
  { title: 'Have it sealed', text: 'Full, it’s sealed for good and numbered. No. 1 is the first pass that ever filled it. There is one No. 1, which is rather the point.' },
]

export default async function BookPage({ params }: Props) {
  const found = await find((await params).key)
  if (!found) notFound()
  const { book, places } = found
  const byId = new Map(places.map((place) => [place.id, place]))
  // Only what the book's own places need goes to the browser, not the whole map.
  const needed = places.filter((place) => book.places.includes(place.id))
  const said = tally(book, await getBookCounts(book.key))
  const slim = { key: book.key, kind: book.kind, name: book.name, company: book.company, cover: book.cover, places: book.places, building: book.building, starts: book.starts, out: book.out }

  return (
    <PassShell>
      <div className="mx-auto max-w-6xl px-4 pb-12 pt-3 sm:px-6 md:pb-16 md:pt-6">
        <p>
          <Link className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold hover:text-azeegle-sea" href={PASS_PATH} prefetch={false}>
            <span aria-hidden="true">←</span> Azeegle Pass
          </Link>
        </p>
        <div className="mt-3 grid items-start gap-x-12 gap-y-7 sm:grid-cols-[12rem_minmax(0,1fr)] md:grid-cols-[15rem_minmax(0,1fr)]">
          <OwnCover book={slim} />
          <div className="min-w-0 sm:pt-2">
            <p className="text-[15px] font-bold uppercase tracking-[0.12em] [overflow-wrap:anywhere]">
              {kindOf(book)}
              {book.company ? (
                <span className="normal-case tracking-normal">
                  {' '}
                  by{' '}
                  <Link className={`${LINK} inline-flex min-h-11 items-center`} href={companyHref(book.company.slug)} prefetch={false}>
                    {book.company.name}
                  </Link>
                </span>
              ) : null}
            </p>
            <h1 className="mt-1 text-balance font-azeegle text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[3.5rem]">{book.name}</h1>
            <p className="mt-3 max-w-xl whitespace-pre-line text-xl leading-snug [overflow-wrap:anywhere]">{book.blurb ?? about(book, book.places.length)}</p>
            <PickUp book={book} places={byId} />
            {said ? <p className="mt-5 max-w-xl leading-relaxed">{said}</p> : null}
          </div>
        </div>

        <section aria-labelledby="places" className="mt-12 md:mt-16">
          <h2 className="font-azeegle text-[1.75rem] font-medium leading-tight tracking-[-0.01em] md:text-[2rem]" id="places">
            {needed.length ? `Its ${count(needed.length, 'place').replace(/^one /, '')}${needed.length === 1 ? '' : ', in order'}` : 'Its places'}
          </h2>
          {needed.length ? (
            <>
              <p className="mt-2 max-w-2xl text-lg leading-relaxed">
                A space for each, waiting for its stamp. The order is the book’s; yours is your own business.
                {book.building.length ? ' A place still being built counts once it’s finished.' : ''}
              </p>
              <div className="mt-7 px-[7px]">
                <BookLeaf book={slim} places={needed} />
              </div>
            </>
          ) : (
            <p className="mt-2 max-w-2xl text-lg leading-relaxed">Its places are gone from the map, and it has none left to stamp.</p>
          )}
        </section>
      </div>

      <section aria-labelledby="how" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
          <h2 className="font-azeegle text-[1.75rem] font-medium leading-tight tracking-[-0.01em] md:text-[2rem]" id="how">
            How a stamp book works
          </h2>
          <ol className="mt-7 grid gap-x-8 gap-y-7 md:grid-cols-3">
            {HOW.map((step, index) => (
              <li className="grid grid-cols-[3rem_minmax(0,1fr)] gap-4" key={step.title}>
                <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-azeegle-glow font-azeegle text-2xl font-semibold">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-azeegle text-xl font-medium">{step.title}</h3>
                  <p className="mt-1 leading-relaxed">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-8 max-w-2xl leading-relaxed">
            A book proves nothing and opens no doors, like the pass it lives in. We count how many have each book, and never say who.{' '}
            <Link className={LINK} href={PASS_PATH} prefetch={false}>
              See your own pass
            </Link>
          </p>
        </div>
      </section>
    </PassShell>
  )
}
