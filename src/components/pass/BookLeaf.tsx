'use client'

import Link from 'next/link'

import { isPlaceCategory } from '@/maps/icons'
import { PLACE_CATEGORIES } from '@/maps/registry'
import { placeHref } from '@/maps/url'
import { progressOf, type StampBook } from '@/pass/books'
import { seedOf, spokenDate } from '@/pass/look'
import { PASS_PATH, type PassPlace, type Stamp as Made } from '@/pass/pass'

import { BookCover } from './BookCover'
import { useOwn } from './own'
import { Stamp } from './Stamp'

import './books.css'

/**
 * The parts of a stamp book's page (/pass/books/[key]) that know the
 * reader: the cover with their ribbon or seal, and the spaces filled with
 * their stamps. The page is the same for everyone and cached; these go by
 * the pass this browser kept from last time (./own.ts) and ask the server
 * nothing, so a book looked at costs no request, signed in or not. Opening
 * /pass brings what's kept up to date.
 */

type Book = Pick<StampBook, 'key' | 'kind' | 'name' | 'company' | 'cover' | 'places' | 'building' | 'starts' | 'out'>

/** What the reader has of a book, by the pass this browser holds; null without one. */
function useMine(book: Book) {
  const { pass } = useOwn()
  if (!pass?.player) return null
  // A pass kept from before there were books has none.
  const held = (pass.books ?? []).find(({ key }) => key === book.key) ?? null
  const stamps = new Map<number, Made>()
  for (const stamp of pass.stamps) if (stamp.place !== null) stamps.set(stamp.place, stamp)
  return { held, stamps, progress: progressOf(book, pass.stamps) }
}

/** The cover on the book's own page, and under it what the reader has of it. */
export function OwnCover({ book }: { book: Book }) {
  const mine = useMine(book)
  const held = mine?.held ?? null
  const { stamped, places } = mine?.progress ?? { stamped: [], places: [] }
  return (
    <div className="mx-auto w-full max-w-[11.5rem] sm:max-w-none">
      <BookCover book={book} className="az-cover-rest w-full" number={held?.seal?.number} state={held ? (held.seal ? 'sealed' : 'held') : undefined} />
      {mine && (held || (book.out && stamped.length)) ? (
        <p className="mt-5 rounded-xl bg-white/75 px-3.5 py-2.5 text-center text-[15px] leading-snug">
          {held?.seal ? (
            <>
              <strong className="font-semibold">Yours is sealed, No. {held.seal.number}.</strong> Full since {spokenDate(held.seal.on)}.
            </>
          ) : held ? (
            <>
              <strong className="font-semibold">In your pass</strong> since {spokenDate(held.on)}: {stamped.length} of {places.length} stamped.
            </>
          ) : (
            <>
              <strong className="font-semibold">
                You have {stamped.length === 1 ? 'one of its stamps' : `${stamped.length} of its stamps`} already.
              </strong>{' '}
              {stamped.length === 1 ? 'It goes in the moment you pick the book up.' : 'They go in the moment you pick the book up.'}
            </>
          )}{' '}
          <Link className="whitespace-nowrap font-semibold text-azeegle-sea underline underline-offset-4" href={PASS_PATH} prefetch={false}>
            Open your pass
          </Link>
        </p>
      ) : null}
    </div>
  )
}

/** The book's places in its order, a space each: empty and waiting, or the reader's own stamp. */
export function BookLeaf({ book, places }: { book: Book; places: PassPlace[] }) {
  const mine = useMine(book)
  const byId = new Map(places.map((place) => [place.id, place]))
  const stops = book.places.flatMap((id) => byId.get(id) ?? [])
  // Where it's picked up is worth saying of a space only when it isn't every one of them.
  const marked = book.out && book.starts.length < stops.length
  return (
    <ol className="az-leaf grid grid-cols-2 gap-x-2 gap-y-5 px-2.5 py-6 sm:grid-cols-3 sm:gap-x-4 sm:px-6 sm:py-8 lg:grid-cols-4">
      {stops.map((place, index) => {
        const stamp = mine?.stamps.get(place.id)
        const waiting = place.underConstruction && !stamp
        const kind = PLACE_CATEGORIES[place.category]?.label ?? 'Place'
        return (
          <li className="az-space flex flex-col items-center px-1.5 pb-2 pt-1 text-center" key={place.id}>
            <span aria-hidden="true" className="self-start font-typewriter text-[13px] font-bold text-[var(--paper-mute)]">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className={`flex h-[6.5rem] w-full items-center justify-center sm:h-32 ${waiting ? 'opacity-60' : ''}`}>
              {stamp ? (
                <Stamp
                  category={isPlaceCategory(stamp.category) ? stamp.category : place.category}
                  className="block h-full w-full overflow-visible mix-blend-multiply"
                  date={stamp.on}
                  hidden
                  name={stamp.name}
                  seed={seedOf(stamp, stamp.on)}
                  town={stamp.town}
                />
              ) : (
                <Stamp category={place.category} className="block h-full w-full overflow-visible" date={null} ghost hidden level name={place.name} seed={place.id} town={place.townName} />
              )}
            </span>
            <Link className="mt-2 block font-semibold leading-snug [overflow-wrap:anywhere]" href={placeHref(place.id)} prefetch={false}>
              <span className="sr-only">{index + 1}. </span>
              {place.name}
            </Link>
            <span className="text-[14px] leading-snug text-[var(--paper-mute)] [overflow-wrap:anywhere]">
              {kind}
              {place.townName ? ` · ${place.townName}` : ' · between towns'}
            </span>
            {stamp ? (
              <span className="mt-0.5 text-[14px] font-semibold leading-snug">Yours since {spokenDate(stamp.on)}</span>
            ) : mine ? (
              <span className="sr-only">Not stamped yet</span>
            ) : null}
            {waiting ? <span className="mt-1 rounded-full border border-dashed border-[var(--paper-mute)] px-2 py-0.5 text-[13px] font-semibold leading-snug">Still being built: it counts once it’s finished</span> : null}
            {marked && book.starts.includes(place.id) ? <span className="mt-1 rounded-full bg-[var(--paper-ink)] px-2.5 py-0.5 text-[13px] font-semibold leading-snug text-[var(--paper)]">The book is picked up here</span> : null}
          </li>
        )
      })}
    </ol>
  )
}
