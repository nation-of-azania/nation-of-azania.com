'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'

import { useMaps } from '@/components/maps/context'
import { useHydrated } from '@/components/maps/hooks'
import type { Coming } from '@/components/maps/panels/coming'
import { LocalTime } from '@/components/maps/panels/islands'
import { LINK, PanelSection } from '@/components/maps/panels/shared'
import { TextButton } from '@/components/maps/ui/chrome'
import { Icon } from '@/components/maps/ui/icons'
import type { MapEvent } from '@/maps/data'
import { townOf } from '@/maps/homes'
import { eventEnd } from '@/maps/time'
import { eventHref } from '@/maps/url'
import { PAPER, seedOf, spokenDate } from '@/pass/look'
import { blocksToEvent, EVENT_MARGIN_MS, eventStampTime, PASS_PATH, type Stamp as StampOf } from '@/pass/pass'

import { Inks } from './Inks'
import { passFor, PassError, press, useOwn } from './own'
import { Stamp } from './Stamp'
import { ownOf, useWhere, WhereLine, type Where } from './where'

import './pass.css'

/**
 * An event's stamp, on its page: a souvenir of the day, only to be had
 * there while it's on (from half an hour before to half an hour after).
 * Before, it's an outline with when it comes out; while it's out, the same
 * "I'm here" as at a place; afterwards it's put away, and the page says how
 * many came. Whoever has it sees their own, with their day on it.
 *
 * As at a place, looking costs nothing: the count comes with the page,
 * whether it's theirs is what the browser remembers of their pass, the time
 * is the reader's own clock, and where they are is read from the Rulercraft
 * map's feed, only while the stamp is out. The one request is the press.
 */

const ABOUT =
  'An event has a stamp of its own for your Azeegle Pass, to be had only by being there: it comes out half an hour before the event begins and is put away half an hour after it ends. It keeps the date, never the time.'

const came = (count: number, over: boolean): string =>
  over
    ? count === 0
      ? 'Nobody took its stamp home.'
      : count === 1
        ? 'One traveller took its stamp home.'
        : `${count.toLocaleString('en-GB')} travellers took its stamp home.`
    : count === 0
      ? 'Nobody has it yet.'
      : count === 1
        ? 'One traveller has it so far.'
        : `${count.toLocaleString('en-GB')} travellers have it so far.`

export function EventStamp({ event, stamped }: { event: MapEvent; /** How many have its stamp, as the page was made. */ stamped: Coming<number> }) {
  const { rights } = useMaps()
  return <Stamping event={event} key={`${event.id}-${rights.user?.id ?? ''}`} stamped={stamped} />
}

function Stamping({ event, stamped }: { event: MapEvent; stamped: Coming<number> }) {
  const { rights, rightsStatus, data, world, now } = useMaps()
  const hydrated = useHydrated()
  useOwn()
  const names = rights.playsAs
  const pass = rights.user ? passFor(names) : null
  const inPass = pass?.stamps.find((stamp) => stamp.event === event.id) ?? null
  const town = townOf(event, data, world)?.name.replace(/_/g, ' ') ?? null
  const place = event.place === null ? null : (data.places.find(({ id }) => id === event.place) ?? null)

  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const [made, setMade] = useState<{ stamp: StampOf; had: boolean } | null>(null)
  const status = useRef<HTMLParagraphElement>(null)

  const stamp = inPass ?? made?.stamp ?? null
  const fresh = Boolean(made && !made.had)
  // By the reader's own clock, so not before the page is theirs: the page as it was made may be a quarter of an hour old.
  const time = hydrated ? eventStampTime(event, now) : null
  const mayPress = rightsStatus === 'known' && rights.user !== null && names.length > 0
  const measure = (players: Parameters<typeof ownOf>[0]): Where => {
    const mine = ownOf(players, names)
    return mine.length ? { status: 'seen', blocks: Math.min(...mine.map(({ x, z }) => blocksToEvent(event, place, [x, z]))) } : { status: 'unseen' }
  }
  const { where, fromLayer, look } = useWhere(mayPress && !stamp && time === 'open', names, measure)
  const count = stamped === undefined ? undefined : stamped + (fresh ? 1 : 0)

  const here = () => {
    if (busy) return
    setBusy(true)
    setWrong(null)
    press({ event: event.id }, names[0]).then(
      (done) => {
        setBusy(false)
        setMade(done)
        requestAnimationFrame(() => status.current?.focus({ preventScroll: true }))
      },
      (error: unknown) => {
        setBusy(false)
        setWrong(error instanceof PassError ? error.message : 'Something went wrong. Try again.')
        if (error instanceof PassError && error.away && !fromLayer) look()
      },
    )
  }
  const PRESS = 'min-h-11 lg:min-h-10'
  const outFrom = new Date(Date.parse(event.startsAt) - EVENT_MARGIN_MS).toISOString()
  const outUntil = new Date(eventEnd(event) + EVENT_MARGIN_MS).toISOString()

  return (
    <PanelSection hint={ABOUT} title="Its stamp">
      <Inks />
      <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4">
        <div className={`flex aspect-square items-center justify-center rounded-md p-1.5 ${fresh ? 'az-pressed-under' : ''}`} style={{ background: PAPER.page }}>
          {stamp ? (
            <Stamp category="event" className={`h-auto w-full overflow-visible mix-blend-multiply ${fresh ? 'az-pressed' : ''}`} date={stamp.on} hidden key={stamp.id} name={stamp.name} plain seed={seedOf(stamp, stamp.on)} town={stamp.town} />
          ) : time === 'open' ? (
            <Stamp category="event" className="h-auto w-full overflow-visible opacity-70 mix-blend-multiply" date={null} hidden level name={event.title} plain seed={`event-${event.id}`} town={town} />
          ) : (
            // Not out: its outline alone, as the pass draws what's still to stamp.
            <Stamp category="event" className="h-auto w-full overflow-visible" date={null} ghost hidden level name={event.title} seed={`event-${event.id}`} town={town} />
          )}
        </div>
        <div className="min-w-0 text-[15px] leading-snug">
          {stamp ? (
            <>
              <p className="font-semibold text-ink-900 focus:outline-none" ref={status} role="status" tabIndex={-1}>
                {fresh ? 'Stamped. You were there, and your pass says so.' : `You were there. In your pass since ${spokenDate(stamp.on)}.`}
              </p>
              <p className="mt-0.5 text-[14px] text-ink-500">
                {fresh && stamp.first ? 'You’re the first to have it. ' : ''}
                {count !== undefined && count > 1 ? `${came(count, time === 'over')} ` : ''}
                <Link className={LINK} href={PASS_PATH} prefetch={false}>
                  Open my pass
                </Link>
              </p>
            </>
          ) : time === null ? (
            <p className="text-ink-500">Looking at the clock…</p>
          ) : time === 'before' ? (
            <>
              <p className="font-semibold text-ink-900">Not out yet.</p>
              <p className="mt-0.5 text-[14px] text-ink-700">
                It comes out <LocalTime className="font-semibold" iso={outFrom} />, half an hour before it begins, and can only be had by being there.
              </p>
            </>
          ) : time === 'over' ? (
            <>
              <p className="font-semibold text-ink-900">Put away.</p>
              <p className="mt-0.5 text-[14px] text-ink-700">It’s over, and its stamp went with it. {count === undefined ? '' : came(count, true)}</p>
            </>
          ) : (
            <>
              <p className="text-ink-700">
                <strong className="font-semibold text-ink-900">Out now</strong>, until <LocalTime iso={outUntil} />. {count === undefined ? '' : came(count, false)}
              </p>
              {rightsStatus !== 'known' ? null : !rights.user ? (
                <p className="mt-1 text-[14px] text-ink-500">
                  <Link className={LINK} href={`/login?next=${encodeURIComponent(eventHref(event.id))}`}>
                    Sign in
                  </Link>{' '}
                  to stamp your{' '}
                  <Link className={LINK} href={PASS_PATH} prefetch={false}>
                    Azeegle Pass
                  </Link>{' '}
                  with it.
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
                  <WhereLine where={where} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {where.status === 'seen' && where.blocks > 0 ? (
                      <>
                        <TextButton aria-disabled className={`${PRESS} cursor-default aria-disabled:opacity-50`} tone="primary">
                          <Icon className="h-3.5 w-3.5" name="pin" /> I’m here
                        </TextButton>
                        {fromLayer ? null : (
                          <TextButton className={PRESS} onClick={look}>
                            Look again
                          </TextButton>
                        )}
                      </>
                    ) : (
                      <TextButton
                        aria-disabled={busy || where.status === 'looking'}
                        className={`${PRESS} aria-disabled:opacity-60 ${where.status === 'seen' ? '!bg-saffron-500 !text-sea-950 hover:!bg-saffron-400' : ''}`}
                        onClick={() => where.status === 'looking' || here()}
                        tone="primary"
                      >
                        <Icon className="h-3.5 w-3.5" name="pin" /> {busy ? 'Pressing…' : 'I’m here'}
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
