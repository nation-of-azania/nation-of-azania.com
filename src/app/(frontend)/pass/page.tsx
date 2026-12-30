import type { Metadata, Viewport } from 'next'
import Link from 'next/link'

import { AZEEGLE_THEME } from '@/components/azeegle/brand'
import { Book } from '@/components/pass/Book'
import { BookCover } from '@/components/pass/BookCover'
import { passMeta } from '@/components/pass/meta'
import { PassShell } from '@/components/pass/Shell'
import { Stamp } from '@/components/pass/Stamp'
import { getPassPlaces } from '@/lib/passPages'
import { PASS_PATH } from '@/pass/pass'

export const metadata: Metadata = passMeta({
  title: 'Azeegle Pass · A passport of places',
  description: 'Stand somewhere in Azania, press, and the place stamps your pass: its own shape, its town’s ink, and the day you came. Part of the game.',
  path: PASS_PATH,
})
export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

/**
 * The same for everyone, and cached: the places and towns come with it, and
 * the browser asks for the reader's own stamps once, as it opens
 * (src/components/pass/own.ts). Made again every hour at most, for places
 * new on the map.
 */
export const revalidate = 3600

const HOW = [
  { category: 'cafe', title: 'Its shape is the kind of place', text: 'Round for somewhere to eat, an arch for a stargate, a ticket for a shop. Ten shapes, and you’ll know them by the second page.' },
  { category: 'townhall', title: 'Its ink is the town', text: 'Every town prints in its own colour. We chose them, so nobody had to argue. A page of one colour means you stayed a while.' },
  { category: 'landmark', title: 'The date is yours', text: 'The day you stood there, as your own calendar had it. Not the hour, and not where you went next.' },
  { category: 'event', title: 'A burst is a day out', text: 'An event has a stamp of its own, out only while it’s on. Miss it and it’s gone, which is rather the point of having been.' },
] as const
const HOW_NAMES = ['Café', 'Town hall', 'Landmark', 'Market day']
const HOW_TOWNS = ['Oasis', 'Georgetown', 'Bloemfontein', 'New Patown']

export default async function PassPage() {
  const { places, books } = await getPassPlaces()
  // Nothing is said of stamp books while there's none to be had.
  const [book] = books.filter(({ out }) => out)
  return (
    <PassShell at="own">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-6 sm:px-6 md:pb-20 md:pt-10">
        <h1 className="max-w-[40rem] text-balance font-azeegle text-[2.5rem] font-semibold leading-[1] tracking-[-0.02em] md:text-[3.5rem]">A passport of places.</h1>
        <p className="mt-3 max-w-[38rem] text-lg leading-relaxed">
          Stand somewhere in the game, press “I’m here”, and the place stamps your pass.{book ? ' Some places hand you a stamp book to fill as well.' : ''} It proves nothing and opens no doors. It’s for the fun of having been.
        </p>
        <div className="mt-6 md:mt-8">
          <Book books={books} places={places} />
        </div>
      </div>

      <section aria-labelledby="how" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
          <h2 className="font-azeegle text-[1.75rem] font-medium leading-tight tracking-[-0.01em] md:text-[2rem]" id="how">
            What a stamp says
          </h2>
          <ul className="mt-7 grid gap-x-10 gap-y-8 md:grid-cols-2">
            {HOW.map((one, index) => (
              <li className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-4" key={one.title}>
                <Stamp category={one.category} className="h-auto w-full overflow-visible" date={null} hidden level name={HOW_NAMES[index]} plain seed={index} town={HOW_TOWNS[index]} />
                <div>
                  <h3 className="font-azeegle text-xl font-medium">{one.title}</h3>
                  <p className="mt-1 leading-relaxed">{one.text}</p>
                </div>
              </li>
            ))}
            {book ? (
              <>
                <li className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-4">
                  <BookCover book={book} className="w-[4.25rem] justify-self-center" hidden state="held" />
                  <div>
                    <h3 className="font-azeegle text-xl font-medium">Books are found, not issued</h3>
                    <p className="mt-1 leading-relaxed">
                      Stamps are collected in stamp books, and each is handed over somewhere in the game. The same “I’m here” does it, and the stamps you had already go in with it.
                    </p>
                  </div>
                </li>
                <li className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-4">
                  <BookCover book={book} className="w-[4.25rem] justify-self-center" hidden number={1} state="sealed" />
                  <div>
                    <h3 className="font-azeegle text-xl font-medium">A full book is sealed</h3>
                    <p className="mt-1 leading-relaxed">For good, and with a number. No. 1 is the first pass that ever filled that book. A place added later opens it again and takes no seal back.</p>
                  </div>
                </li>
              </>
            ) : null}
          </ul>
        </div>
      </section>

      <section aria-labelledby="kept" className="bg-azeegle-haze">
        <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-6 px-4 py-12 sm:px-6 md:grid-cols-2 md:py-16">
          <div>
            <h2 className="font-azeegle text-[1.75rem] font-medium leading-tight tracking-[-0.01em] md:text-[2rem]" id="kept">
              We love knowing where you’ve been.
            </h2>
            <p className="mt-3 text-lg leading-relaxed">So here is exactly what your pass keeps.</p>
          </div>
          <ul className="space-y-3 leading-relaxed">
            <li>
              <strong className="font-semibold">Kept:</strong> the place or the event, and the date you pressed. That’s the stamp.{book ? ' Of a stamp book: that you have it, the day you picked it up, and the day it was full, with its number.' : ''}
            </li>
            <li>
              <strong className="font-semibold">Not kept:</strong> the time, where you were standing, where you went before or after, or that you tried and were too far away.
            </li>
            <li>
              <strong className="font-semibold">Only when you press.</strong> Nothing stamps itself. When you do press, we look at the live map once to see that you’re there.
            </li>
            <li>
              <strong className="font-semibold">If you stay the minute,</strong> we look once more when it’s up, and keep that you may review the place, for a week. Leave early and nothing is kept of the stay. A review you write is kept with the name you signed it, and your pass shows you the stars you gave. Nobody else’s does.
            </li>
            <li>
              <strong className="font-semibold">Yours alone,</strong> until you choose to show it. Shown, it gives the month and not the day. A stamp you take out is gone from our records too.{book ? ' So is a book you put down; a sealed one leaves its number behind with nobody’s name on it, so no number is given out twice.' : ''}
            </li>
            <li>
              People’s homes have no stamp and no reviews. Everywhere else on{' '}
              <Link className="font-semibold text-azeegle-sea underline underline-offset-4" href="/maps" prefetch={false}>
                Azeegle Maps
              </Link>{' '}
              does.
            </li>
          </ul>
        </div>
      </section>
    </PassShell>
  )
}
