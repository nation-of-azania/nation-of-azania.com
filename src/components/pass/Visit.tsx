'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import { api, ApiError, messageOf } from '@/components/maps/api'
import { useMaps } from '@/components/maps/context'
import { useLatest } from '@/components/maps/hooks'
import type { Coming } from '@/components/maps/panels/coming'
import { keep, Stars } from '@/components/maps/panels/Reviews'
import { dayOf, draftOf, Form, Minute, PRESS, type Draft, type Stay, type Wrong } from '@/components/maps/panels/ReviewWriting'
import { LINK, PanelSection } from '@/components/maps/panels/shared'
import { steadyTimeout } from '@/components/maps/steady'
import { Notice, TextButton } from '@/components/maps/ui/chrome'
import { Icon } from '@/components/maps/ui/icons'
import type { MapPlace } from '@/maps/data'
import { townOf } from '@/maps/homes'
import { isOwnPlace, isReviewable, STAY_MS, type MyReview, type ReviewAct, type ReviewAnswer } from '@/maps/reviews'
import { placeHref } from '@/maps/url'
import { PAPER, seedOf, spokenDate } from '@/pass/look'
import { isStampable, PASS_PATH, setsOf, type Stamp as StampOf } from '@/pass/pass'

import { Inks } from './Inks'
import { noteReview, passFor, PassError, press, useOwn } from './own'
import { Stamp } from './Stamp'
import { nearestTo, useWhere, WhereLine } from './where'

import './pass.css'

/**
 * A visit, on a place's page on Azeegle Maps: one "I'm here" for all there
 * is to have from standing there. The press puts the place's stamp in the
 * reader's pass at once; where the place can be reviewed, the same press
 * begins the minute, and whoever is still there when it's up may write a
 * review, then or within the week. Leaving early costs nothing: the stamp
 * is theirs. (Stamp books will be handed over by this press too.)
 *
 * Looking costs nothing: the count comes with the page, what the reader has
 * here is what their browser remembers of their pass (./own.ts), and how
 * far they are is read from the Rulercraft map's own feed (./where.ts).
 * The site is asked when they press, when the minute is up, and when they
 * open, post or remove a review: one press, one request.
 */

const ABOUT =
  'Stand here in the game and press “I’m here”: the place’s stamp goes in your Azeegle Pass, with the date and never the time. Stay a minute after that and you can review it too, then or within a week.'
const ABOUT_STAMP = 'Stand here in the game and press “I’m here”: the place’s stamp goes in your Azeegle Pass, with the date and never the time.'

const people = (count: number): string =>
  count === 0 ? 'Nobody has stamped here yet.' : count === 1 ? 'One traveller has stamped here.' : `${count.toLocaleString('en-GB')} travellers have stamped here.`

export function Visit({ place, stamped, azeegles }: { place: MapPlace; /** How many have its stamp, as the page was made. */ stamped: Coming<number>; /** One of Azeegle's own places. */ azeegles: boolean }) {
  const { rights } = useMaps()
  if (!isStampable(place.category)) return null
  return <Visiting azeegles={azeegles} key={`${place.id}-${rights.user?.id ?? ''}`} place={place} stamped={stamped} />
}

type Step =
  | { at: 'idle'; said?: 'written' | 'removed' }
  /** `waiting` out the minute, `looking` at the end of it, or `missed`: to be tried again. */
  | { at: 'staying'; how: 'waiting' | 'looking' | 'missed'; stay: Stay }
  | { at: 'writing'; arrived: boolean }

function Visiting({ place, stamped, azeegles }: { place: MapPlace; stamped: Coming<number>; azeegles: boolean }) {
  const { rights, rightsStatus, data, world, now } = useMaps()
  // Read so the section follows the browser's copy of the pass.
  useOwn()
  const names = rights.playsAs
  const pass = rights.user ? passFor(names) : null
  const inPass = pass?.stamps.find((stamp) => stamp.place === place.id) ?? null
  const town = townOf(place, data, world)?.name.replace(/_/g, ' ') ?? null
  /** A home has neither; a district only its stamp; nobody reviews their own place, and an account kept from the map reviews none. */
  const mayReview = isReviewable(place.category) && rights.actsAs.length > 0 && !isOwnPlace(place, rights.actsAs, rights.keeps)

  const [busy, setBusy] = useState<'press' | ReviewAct | null>(null)
  const [wrong, setWrong] = useState<Wrong | null>(null)
  /** The stamp as this press answered it; `had` when it was in the pass all along. */
  const [made, setMade] = useState<{ stamp: StampOf; had: boolean } | null>(null)
  const [step, setStep] = useState<Step>({ at: 'idle' })
  /** What they have of a review here, once the site has said. */
  const [mine, setMine] = useState<MyReview | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  /** Whom the minute was stood as. */
  const [stoodAs, setStoodAs] = useState<string | null>(null)
  const status = useRef<HTMLParagraphElement>(null)

  const stamp = inPass ?? made?.stamp ?? null
  const fresh = Boolean(made && !made.had)
  const mayPress = rightsStatus === 'known' && rights.user !== null && names.length > 0
  const { where, fromLayer, look } = useWhere(mayPress && !stamp, names, (players) => nearestTo(place, players, names))

  // What the pass's own copy says they have here, until the site says it itself.
  const kept = pass?.reviews.find((review) => review.place === place.id) ?? null
  const stars = mine ? (mine.review?.stars ?? null) : (kept?.stars ?? null)
  const lasting = mine ? mine.visitUntil : (kept?.until ?? null)
  const until = lasting && lasting > now ? lasting : null
  /** The name it's signed with as their own: the player they stood there as. */
  const signer = (now: MyReview | null) => now?.player ?? stoodAs ?? rights.actsAs[0] ?? ''

  const count = stamped === undefined ? undefined : stamped + (fresh ? 1 : 0)
  const progress = useMemo(() => {
    if (!fresh || !pass) return null
    const set = setsOf(data.places, data.towns, pass.stamps).find(({ kind, places }) => kind === 'town' && places.includes(place.id))
    return set ? `${set.stamped.length} of ${set.places.length} in ${set.name}.` : null
  }, [fresh, pass, data.places, data.towns, place.id])

  /** Counts what's been asked, so an answer to something since given up is let go. */
  const turn = useRef(0)
  const ask = (act: ReviewAct, sent: Record<string, unknown>, then: (answer: ReviewAnswer) => void, refused?: (error: unknown) => void) => {
    const asked = ++turn.current
    setBusy(act)
    setWrong(null)
    api.review(place.id, act, sent).then(
      (answer) => {
        // What's written is written, whoever still waits for it.
        if (answer.reviews) keep(place.id, answer.reviews)
        if (answer.mine) noteReview(place.id, answer.mine, names)
        if (asked !== turn.current) return
        setBusy(null)
        if (answer.mine) setMine(answer.mine)
        then(answer)
      },
      (error: unknown) => {
        if (asked !== turn.current) return
        setBusy(null)
        setWrong({ message: messageOf(error), field: error instanceof ApiError ? error.detail.field : undefined })
        refused?.(error)
      },
    )
  }
  const idle = (said?: 'written' | 'removed') => {
    turn.current++
    setBusy(null)
    setWrong(null)
    setStep({ at: 'idle', said })
  }
  /** On to the form, for whoever has a review here or the week to write one. */
  const write = (now: MyReview, arrived = false) => {
    if (now.hidden || (!now.review && !(now.visitUntil && now.visitUntil > Date.now()))) return setStep({ at: 'idle' })
    setDraft((had) => had ?? draftOf(now, signer(now)))
    setStep({ at: 'writing', arrived })
  }

  /** "I'm here": the stamp and, where there's a review to be had, the start of the minute. */
  const here = () => {
    if (busy) return
    const asked = ++turn.current
    setBusy('press')
    setWrong(null)
    press({ place: place.id }, names[0]).then(
      (done) => {
        if (asked !== turn.current) return
        setBusy(null)
        setMade({ stamp: done.stamp, had: done.had })
        if (done.mine) setMine(done.mine)
        if (done.stay) {
          setStoodAs(done.stay.player)
          setStep({ at: 'staying', how: 'waiting', stay: { ...done.stay, until: Date.now() + STAY_MS } })
        } else if (done.had && done.mine && mayReview) write(done.mine)
        if (!done.stay) requestAnimationFrame(() => status.current?.focus({ preventScroll: true }))
      },
      (error: unknown) => {
        if (asked !== turn.current) return
        setBusy(null)
        setWrong({ message: error instanceof PassError ? error.message : 'Something went wrong. Try again.' })
        // The site looked and didn't find them here: what the browser thought is out of date.
        if (error instanceof PassError && error.away && !fromLayer && !stamp) look()
      },
    )
  }
  const finish = (stay: Stay) => {
    setStep({ at: 'staying', how: 'looking', stay })
    ask(
      'stayed',
      { token: stay.token },
      ({ mine: now }) => now && write(now, true),
      // Unless the stay itself is over, what was seen at its start still holds, and may be tried again.
      (error) => setStep(error instanceof ApiError && error.detail.over ? { at: 'idle' } : { at: 'staying', how: 'missed', stay }),
    )
  }
  const open = () => {
    if (busy) return
    if (mine) {
      setWrong(null)
      write(mine)
    } else ask('mine', {}, ({ mine: now }) => now && write(now))
  }

  // The minute, by the clock on the wall and not by counting: a tab behind the game, or a phone that slept, is right
  // on its return. Leaving the page takes the minute away; the stamp stays.
  const waiting = step.at === 'staying' && step.how === 'waiting' ? step.stay : null
  const finishNow = useLatest(finish)
  useEffect(() => {
    if (!waiting) return
    let cancel = () => {}
    const check = () => {
      cancel()
      const left = waiting.until - Date.now()
      if (left > 0) cancel = steadyTimeout(check, left)
      else finishNow.current(waiting)
    }
    const back = () => {
      if (document.visibilityState === 'visible') check()
    }
    check()
    document.addEventListener('visibilitychange', back)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', back)
    }
  }, [waiting, finishNow])

  // The keyboard goes along from step to step, unless the reader has taken it elsewhere on the page meanwhile.
  const section = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const last = useRef<Step['at']>('idle')
  useEffect(() => {
    if (last.current === step.at) return
    last.current = step.at
    const active = document.activeElement
    if (active && active !== document.body && !section.current?.contains(active)) return
    const target = (step.at === 'idle' ? section.current : box.current)?.querySelector<HTMLElement>('[data-lead]')
    target?.focus({ preventScroll: true })
    box.current?.scrollIntoView({ block: 'nearest' })
    // A step taller than the panel is read from its top.
    target?.scrollIntoView({ block: 'nearest' })
  }, [step.at])

  const said =
    step.at !== 'idle' || !step.said ? null : step.said === 'removed' ? 'Your review is gone.' : azeegles ? 'Azeegle thanks you for your five stars.' : 'Thank you. Your review is up.'
  const notice =
    wrong && !(step.at === 'writing' && wrong.field) ? (
      <Notice className="mt-3" tone="warning">
        {wrong.message}
      </Notice>
    ) : null
  const pressing = busy === 'press'

  return (
    <PanelSection hint={isReviewable(place.category) ? ABOUT : ABOUT_STAMP} title={stamp ? 'Your visit' : 'Been here?'}>
      <Inks />
      <div ref={section}>
        <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4">
          <div className={`flex aspect-square items-center justify-center rounded-md p-2 ${fresh ? 'az-pressed-under' : ''}`} style={{ background: PAPER.page }}>
            {stamp ? (
              <Stamp category={stamp.category} className={`h-auto w-full overflow-visible mix-blend-multiply ${fresh ? 'az-pressed' : ''}`} date={stamp.on} hidden key={stamp.id} name={stamp.name} plain seed={seedOf(stamp, stamp.on)} town={stamp.town} />
            ) : (
              <Stamp category={place.category} className="h-auto w-full overflow-visible opacity-70 mix-blend-multiply" date={null} hidden level name={place.name} plain seed={place.id} town={town} />
            )}
          </div>
          <div className="min-w-0 text-[15px] leading-snug">
            {stamp ? (
              <>
                <p className="font-semibold text-ink-900 focus:outline-none" ref={status} role="status" tabIndex={-1}>
                  {fresh ? 'Stamped. It’s in your pass.' : `In your pass since ${spokenDate(stamp.on)}.`}
                </p>
                <p className="mt-0.5 text-[14px] text-ink-500">
                  {fresh && stamp.first ? 'You’re the first ever to stamp here. ' : ''}
                  {progress ? `${progress} ` : ''}
                  <Link className={LINK} href={PASS_PATH} prefetch={false}>
                    Open my pass
                  </Link>
                </p>
                {mayReview && step.at === 'idle' ? (
                  mine?.hidden ? (
                    <p className="mt-2 text-[14px] text-ink-700">An administrator took your review of this place down, so you can’t change it or write another.</p>
                  ) : stars ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[14px] text-ink-700">
                        You gave it <Stars className="h-4 w-auto" value={stars} />
                      </span>
                      <TextButton aria-disabled={busy === 'mine'} className={`${PRESS} aria-disabled:opacity-60`} data-lead onClick={open}>
                        <Icon className="h-3.5 w-3.5" name="pencil" /> {busy === 'mine' ? 'One moment…' : 'Change your review'}
                      </TextButton>
                    </div>
                  ) : until ? (
                    <div className="mt-2">
                      <p className="text-[14px] text-ink-700">You stayed your minute. The review can be written until {dayOf(until)}.</p>
                      <TextButton aria-disabled={busy === 'mine'} className={`${PRESS} mt-1.5 aria-disabled:opacity-60`} data-lead onClick={open} tone="primary">
                        <Icon className="h-3.5 w-3.5" name="pencil" /> {busy === 'mine' ? 'One moment…' : draft ? 'Finish your review' : 'Write your review'}
                      </TextButton>
                    </div>
                  ) : (
                    <div className="mt-2">
                      <p className="text-[14px] text-ink-700">{fresh || made ? 'To review it, stay a minute.' : 'Here again? Stay a minute and you can review it.'}</p>
                      <TextButton aria-disabled={pressing} className={`${PRESS} mt-1.5 aria-disabled:opacity-60`} data-lead onClick={here}>
                        <Icon className="h-3.5 w-3.5" name="pin" /> {pressing ? 'Looking for you…' : 'I’m here'}
                      </TextButton>
                    </div>
                  )
                ) : null}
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
                    here{isReviewable(place.category) ? ', and to review the place' : ''}.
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
                          aria-disabled={pressing || where.status === 'looking'}
                          className={`${PRESS} aria-disabled:opacity-60 ${where.status === 'seen' ? '!bg-saffron-500 !text-sea-950 hover:!bg-saffron-400' : ''}`}
                          onClick={() => where.status === 'looking' || here()}
                          tone="primary"
                        >
                          <Icon className="h-3.5 w-3.5" name="pin" /> {pressing ? 'Pressing…' : 'I’m here'}
                        </TextButton>
                      )}
                    </div>
                    <p className="mt-1.5 text-[13px] text-ink-500">{mayReview ? 'It stamps your pass. Stay a minute and you can review it too.' : 'It stamps your pass.'}</p>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Always here, so that what's put in it is read out. */}
        <div role="status">
          {said ? (
            <Notice className="mt-3" live={false} tone="success">
              {said}
            </Notice>
          ) : null}
        </div>
        {step.at === 'idle' ? notice : null}

        <div className="scroll-mb-4" ref={box}>
          {step.at === 'staying' ? <Minute how={step.how} notice={notice} onAgain={() => finish(step.stay)} onLeave={() => idle()} place={place} stay={step.stay} /> : null}
          {step.at === 'writing' && mine && draft ? (
            <Form
              arrived={step.arrived}
              busy={busy === 'press' ? null : busy}
              category={place.category}
              draft={draft}
              mine={mine}
              onChange={setDraft}
              onClose={() => {
                // What was new is kept for later; a change given up is given up.
                if (mine.review) setDraft(null)
                idle()
              }}
              onRemove={(then) =>
                ask(
                  'remove',
                  {},
                  () => {
                    setDraft(null)
                    setStep({ at: 'idle', said: 'removed' })
                  },
                  then,
                )
              }
              onWrite={(review) =>
                ask('write', review, () => {
                  setDraft(null)
                  setStep({ at: 'idle', said: 'written' })
                })
              }
              onWrong={setWrong}
              passShown={Boolean(pass?.shown)}
              player={signer(mine)}
              wrong={wrong}
            />
          ) : null}
        </div>
      </div>
    </PanelSection>
  )
}
