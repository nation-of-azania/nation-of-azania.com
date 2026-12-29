'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useMaps } from '@/components/maps/context'
import { useStore } from '@/components/maps/hooks'
import type { Coming } from '@/components/maps/panels/coming'
import { LINK, PanelSection } from '@/components/maps/panels/shared'
import { TextButton } from '@/components/maps/ui/chrome'
import type { MapPlace } from '@/maps/data'
import { townOf } from '@/maps/homes'
import type { LivePlayer } from '@/maps/players'
import { placeHref } from '@/maps/url'
import { PAPER, seedOf, spokenDate } from '@/pass/look'
import { blocksTo, isStampable, PASS_PATH, setsOf, type Stamp as StampOf } from '@/pass/pass'

import { Inks } from './Inks'
import { passFor, PassError, press, useOwn } from './own'
import { Stamp } from './Stamp'
import { lookOnce } from './where'

import './pass.css'

/**
 * A place's stamp on its page on Azeegle Maps: what it looks like, how many
 * have it, and the press. Small, beside the reviews, and not to be taken
 * for them: a review asks for a minute at the place, a stamp for being
 * there as one presses.
 *
 * Looking costs nothing: the count comes with the page, whether it's in the
 * reader's pass is what their browser remembers (./own.ts), and how far
 * they are is read from the Rulercraft map's own feed, which the browser
 * reads itself: from the players' layer while that's on, otherwise once as
 * the page opens and again only when they ask. The one request to the
 * site is the press.
 */

const ABOUT =
  'Every place has a stamp for your Azeegle Pass: stand here in the game and press. It keeps the place and the date, never the time. A review is something else: that asks you to stay a minute.'

type Where = { status: 'unknown' | 'looking' | 'unseen' | 'down' } | { status: 'seen'; blocks: number }

/** The nearest of their players to the place, of those the map shows. */
const nearest = (place: MapPlace, players: readonly LivePlayer[], names: readonly string[]): Where => {
  const mine = players.filter(({ name }) => names.some((own) => own.toLowerCase() === name.toLowerCase()))
  return mine.length ? { status: 'seen', blocks: Math.min(...mine.map(({ x, z }) => blocksTo(place, [x, z]))) } : { status: 'unseen' }
}

const people = (count: number): string =>
  count === 0 ? 'Nobody has stamped here yet.' : count === 1 ? 'One traveller has stamped here.' : `${count.toLocaleString('en-GB')} travellers have stamped here.`

export function PlaceStamp({ place, stamped }: { place: MapPlace; /** How many have its stamp, as the page was made. */ stamped: Coming<number> }) {
  if (!isStampable(place.category)) return null
  return <Stampable key={place.id} place={place} stamped={stamped} />
}

function Stampable({ place, stamped }: { place: MapPlace; stamped: Coming<number> }) {
  const { rights, rightsStatus, data, world, liveStore } = useMaps()
  const live = useStore(liveStore)
  // Read so the section follows the browser's copy of the pass.
  useOwn()
  const names = rights.playsAs
  const pass = rights.user ? passFor(names) : null
  const mine = pass?.stamps.find((stamp) => stamp.place === place.id) ?? null
  const town = townOf(place, data, world)?.name.replace(/_/g, ' ') ?? null

  const [looked, setLooked] = useState<Where>({ status: 'unknown' })
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  /** The stamp just made here, for the moment it comes down; `had` when it was in the pass all along. */
  const [made, setMade] = useState<{ stamp: StampOf; had: boolean } | null>(null)
  const said = useRef<HTMLParagraphElement>(null)

  const mayPress = rightsStatus === 'known' && rights.user !== null && names.length > 0 && !mine
  const fromLayer = live.status === 'live'
  const look = () => {
    setLooked({ status: 'looking' })
    void lookOnce().then((players) => setLooked(players ? nearest(place, players, names) : { status: 'down' }))
  }
  // Once, as the page opens for someone who could press; the players' layer, where it's on, is already reading.
  const lookedFor = useRef(false)
  useEffect(() => {
    if (!mayPress || fromLayer || lookedFor.current) return
    lookedFor.current = true
    look()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one look, when they first could press
  }, [mayPress, fromLayer])
  const where: Where = fromLayer ? nearest(place, live.players, names) : looked

  const stamp = mine ?? made?.stamp ?? null
  const count = stamped === undefined ? undefined : stamped + (made && !made.had ? 1 : 0)
  const progress = useMemo(() => {
    if (!made || !pass) return null
    const set = setsOf(data.places, data.towns, pass.stamps).find(({ kind, places }) => kind === 'town' && places.includes(place.id))
    return set ? `${set.stamped.length} of ${set.places.length} in ${set.name}.` : null
  }, [made, pass, data.places, data.towns, place.id])

  const go = () => {
    if (busy) return
    setBusy(true)
    setWrong(null)
    press(place.id, names[0]).then(
      (done) => {
        setBusy(false)
        setMade(done)
        requestAnimationFrame(() => said.current?.focus({ preventScroll: true }))
      },
      (error: unknown) => {
        setBusy(false)
        setWrong(error instanceof PassError ? error.message : 'Something went wrong. Try again.')
        // The server looked and didn't find them here: what the browser thought is out of date.
        if (error instanceof PassError && error.away && !fromLayer) look()
      },
    )
  }

  return (
    <PanelSection hint={ABOUT} title="Its stamp">
      <Inks />
      <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4">
        <div className={`flex aspect-square items-center justify-center rounded-md p-2 ${made && !made.had ? 'az-pressed-under' : ''}`} style={{ background: PAPER.page }}>
          {stamp ? (
            <Stamp category={stamp.category} className={`h-auto w-full overflow-visible mix-blend-multiply ${made && !made.had ? 'az-pressed' : ''}`} date={stamp.on} hidden key={stamp.id} name={stamp.name} plain seed={seedOf(stamp, stamp.on)} town={stamp.town} />
          ) : (
            <Stamp category={place.category} className="h-auto w-full overflow-visible opacity-70 mix-blend-multiply" date={null} hidden level name={place.name} plain seed={place.id} town={town} />
          )}
        </div>
        <div className="min-w-0 text-[15px] leading-snug">
          {stamp ? (
            <>
              <p className="font-semibold text-ink-900 focus:outline-none" ref={said} role="status" tabIndex={-1}>
                {made && !made.had ? 'Stamped. It’s in your pass.' : `In your pass since ${spokenDate(stamp.on)}.`}
              </p>
              <p className="mt-0.5 text-[14px] text-ink-500">
                {made && !made.had && stamp.first ? 'You’re the first ever to stamp here. ' : ''}
                {progress ? `${progress} ` : ''}
                <Link className={LINK} href={PASS_PATH} prefetch={false}>
                  Open my pass
                </Link>
              </p>
            </>
          ) : (
            <>
              <p className="text-ink-700">{count === undefined ? <span className="text-ink-500">Counting the stamps…</span> : people(count)}</p>
              {rightsStatus !== 'known' ? null : !rights.user ? (
                <p className="mt-1 text-[14px] text-ink-500">
                  <Link className={LINK} href={`/login?next=${encodeURIComponent(placeHref(place.id))}`}>
                    Sign in
                  </Link>{' '}
                  to stamp your{' '}
                  <Link className={LINK} href={PASS_PATH} prefetch={false}>
                    Azeegle Pass
                  </Link>{' '}
                  here.
                </p>
              ) : !names.length ? (
                <p className="mt-1 text-[14px] text-ink-500">
                  Your account has no confirmed player yet, so the map can’t tell which one is you.{' '}
                  <Link className={LINK} href="/account" prefetch={false}>
                    Your account
                  </Link>{' '}
                  says how.
                </p>
              ) : (
                <>
                  <p aria-live="polite" className="mt-1 text-[14px] text-ink-500">
                    {where.status === 'seen' ? (
                      where.blocks === 0 ? (
                        <strong className="font-semibold text-ink-900">You’re here.</strong>
                      ) : (
                        <>
                          <strong className="font-semibold text-ink-900">
                            {where.blocks.toLocaleString('en-GB')} {where.blocks === 1 ? 'block' : 'blocks'} to go.
                          </strong>{' '}
                          The stamp wakes when you’re standing here.
                        </>
                      )
                    ) : where.status === 'looking' ? (
                      'Looking for you on the map…'
                    ) : where.status === 'unseen' ? (
                      'The map can’t see you just now. Stand here in the game, in the main world, and press.'
                    ) : where.status === 'down' ? (
                      'The Rulercraft map isn’t answering, so we can’t tell how far you are. Stand here and press.'
                    ) : (
                      'Stand here in the game, and press.'
                    )}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {where.status === 'seen' && where.blocks > 0 ? (
                      <>
                        <TextButton aria-disabled className="min-h-11 cursor-default aria-disabled:opacity-50 lg:min-h-10" tone="primary">
                          Stamp my pass
                        </TextButton>
                        {fromLayer ? null : (
                          <TextButton className="min-h-11 lg:min-h-10" onClick={look}>
                            Look again
                          </TextButton>
                        )}
                      </>
                    ) : (
                      <TextButton
                        aria-disabled={busy || where.status === 'looking'}
                        className={`min-h-11 aria-disabled:opacity-60 lg:min-h-10 ${where.status === 'seen' ? '!bg-saffron-500 !text-sea-950 hover:!bg-saffron-400' : ''}`}
                        onClick={() => where.status === 'looking' || go()}
                        tone="primary"
                      >
                        {busy ? 'Pressing…' : 'Stamp my pass'}
                      </TextButton>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          {wrong ? (
            <p className="mt-2 text-[14px] font-semibold text-coral-700" role="alert">
              {wrong}
            </p>
          ) : null}
        </div>
      </div>
    </PanelSection>
  )
}
