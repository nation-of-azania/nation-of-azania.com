'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'

import { cn } from '@/blocks/components/shared'
import { prose } from '@/business/rules'
import { Sun } from '@/components/site/Flag'
import type { MapPlace } from '@/maps/data'
import { ICONS, PlaceIcon } from '@/maps/icons'
import { PLACE_CATEGORIES, sellsWares, type PlaceCategory } from '@/maps/registry'
import {
  isOwnPlace,
  isReviewable,
  NO_PEN,
  PEN_MAX,
  readReview,
  REVIEW_MAX,
  REVIEW_RULE,
  reviewAbout,
  STARS_MAX,
  STAY_MS,
  type MyReview,
  type PlaceReviews,
  type ReviewAct,
  type ReviewAnswer,
  type ReviewWords,
  type ShownReview,
} from '@/maps/reviews'
import { placeHref } from '@/maps/url'

import { api, ApiError, messageOf } from '../api'
import { useMaps } from '../context'
import { createStore, useLatest, useStore } from '../hooks'
import { placeColour } from '../layers/PlacesLayer'
import { steadyTimeout } from '../steady'
import { FIELD, LABEL, Notice, TextButton } from '../ui/chrome'
import { Head } from '../ui/Head'
import { HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'
import { ComingText, ComingWords, type Coming } from './coming'
import { LINK, PanelSection } from './shared'

/**
 * What players say of a place: its stars, the newest reviews, and, for a
 * player whose place it isn't, the way to write one (src/maps/reviews.ts has
 * the rules). Reading asks for nothing, since the reviews come with the page.
 * Writing asks once the reader presses, and never on its own: at both ends
 * of the minute they stand there, and when they post.
 */

// ── The reviews as they now stand ────────────────────────────────────────────

/** What this tab was answered after a change, by place: the cached page may be from before it. */
const answered = createStore<ReadonlyMap<number, PlaceReviews>>(new Map())
const keep = (place: number, reviews: PlaceReviews) => answered.set(new Map(answered.get()).set(place, reviews))

/** The later of the page's own and this tab's. */
function useReviews(place: number, served: Coming<PlaceReviews>): Coming<PlaceReviews> {
  const kept = useStore(answered).get(place)
  return kept && (!served || kept.at > served.at) ? kept : served
}

// ── Stars ────────────────────────────────────────────────────────────────────

/** The landmark's star, on the icons' grid of 24; its points reach from 3.2 to 20.8 across. */
const STAR = ICONS.landmark.d
const EACH = Array.from({ length: STARS_MAX }, (_, index) => index)

/** Five stars in a row, `value` of them filled, to the tenth: outlined where they aren't, so they don't go by colour alone. */
function Stars({ value, className }: { value: number; className?: string }) {
  const whole = Math.floor(value)
  const width = whole * 24 + (value > whole ? 3.2 + (value - whole) * 17.6 : 0)
  const row = EACH.map((index) => <path d={STAR} key={index} transform={`translate(${index * 24})`} />)
  return (
    <svg aria-label={`${value} out of ${STARS_MAX} stars`} className={cn('shrink-0 text-saffron-500', className)} role="img" viewBox="0 0 120 24" xmlns="http://www.w3.org/2000/svg">
      <g fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth={1.6}>
        {row}
      </g>
      {/* An svg of its own, which clips what runs past its width. */}
      <svg fill="currentColor" height={24} width={width}>
        {row}
      </svg>
    </svg>
  )
}

const sectionId = (place: number) => `reviews-of-${place}`

/** The average beside a place's kind, over its name, and the way down to the reviews. Nothing until there is one. */
export function Rating({ place, reviews: served }: { place: MapPlace; reviews: Coming<PlaceReviews> }) {
  const average = useReviews(place.id, served)?.average
  if (!average || !isReviewable(place.category)) return null
  const go = () => {
    const section = document.getElementById(sectionId(place.id))
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  return (
    <>
      <span aria-hidden="true">·</span>
      <button
        aria-label={`${average.toFixed(1)} out of ${STARS_MAX} stars: go to the reviews`}
        className="-my-1.5 inline-flex shrink-0 items-center gap-1 py-1.5 tracking-normal tabular-nums hover:underline focus-visible:outline-saffron-500"
        onClick={go}
        type="button"
      >
        <svg aria-hidden="true" className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
          <path d={STAR} />
        </svg>
        {average.toFixed(1)}
      </button>
    </>
  )
}

// ── Reading ──────────────────────────────────────────────────────────────────

const ABOUT_REVIEWS =
  'What players say of what’s on offer here and how their visit went, not of how it’s built. Each of them stood here for a minute first: Azeegle Maps looked. They choose the name they sign with.'

/** How many show before the rest is unfolded. */
const FEW = 3

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** "December 2026", of "2026-12". */
const monthOf = (month: string): string => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`

/** The section on a place's page; nothing for a home. */
export function Reviews({ place, reviews: served }: { place: MapPlace; reviews: Coming<PlaceReviews> }) {
  const reviews = useReviews(place.id, served)
  if (!isReviewable(place.category)) return null
  return (
    // Clear of the search that floats over a wide panel's head.
    <div className="scroll-mt-(--az-float,0px) focus:outline-none" id={sectionId(place.id)} tabIndex={-1}>
      <PanelSection hint={ABOUT_REVIEWS} title="Reviews">
        {reviews ? (
          <div className="az-arrive">
            <Summary reviews={reviews} />
            <List reviews={reviews} />
          </div>
        ) : (
          <>
            <p className="text-[15px]">
              <ComingWords width="9rem" />
            </p>
            <ComingText className="mt-2 text-[15px] leading-relaxed" lines={2} />
          </>
        )}
        {/* Only once the page is here: what's begun on the shell's own drawing of it would go with it. */}
        {served ? <Writing azeegles={served.azeegles} place={place} /> : null}
      </PanelSection>
    </div>
  )
}

function Summary({ reviews: { average, count, azeegles } }: { reviews: PlaceReviews }) {
  if (average === null) {
    return (
      <p className="text-[15px] text-ink-500">
        {count === 0 ? <span className="italic">Nobody has reviewed it yet.</span> : `${count === 1 ? 'One rating' : 'Two ratings'} so far. It takes three to make an average.`}
      </p>
    )
  }
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-2.5">
        <span aria-hidden="true" className="font-display text-3xl leading-none text-sea-950 lining-nums tabular-nums">
          {average.toFixed(1)}
        </span>
        <Stars className="h-5 w-auto" value={average} />
        <span className="text-[14px] text-ink-500">
          {count} {count === 1 ? 'rating' : 'ratings'}
          {azeegles ? <HintMark label="About these stars" text="Every place of Azeegle’s has five stars. We checked." /> : null}
        </span>
      </p>
      {count === 0 ? <p className="mt-2 text-[15px] italic text-ink-500">Nobody has reviewed it yet. The stars were here when we opened.</p> : null}
    </>
  )
}

function List({ reviews: { reviews, count } }: { reviews: PlaceReviews }) {
  const { rights } = useMaps()
  const [all, setAll] = useState(false)
  const next = useRef<HTMLLIElement>(null)
  if (!reviews.length) return null
  const shown = all ? reviews : reviews.slice(0, FEW)
  const more = reviews.length - FEW
  return (
    <>
      <ul className="mt-2 divide-y divide-sand-300/70">
        {shown.map((review, index) => (
          <Review admin={rights.admin} key={review.id} ref={index === FEW ? next : undefined} review={review} />
        ))}
      </ul>
      {all && count > reviews.length ? <p className="pb-2 text-[13px] text-ink-500">These are the newest {reviews.length} of {count}.</p> : null}
      {more > 0 ? (
        <button
          aria-expanded={all}
          className="-mx-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-[14px] font-semibold text-sea-700 hover:text-sea-900 focus-visible:outline-saffron-500 lg:min-h-9"
          onClick={() => {
            setAll(!all)
            // On to the first of those just unfolded, for the keyboard and a screen reader.
            if (!all) requestAnimationFrame(() => next.current?.focus({ preventScroll: true }))
          }}
          type="button"
        >
          <Icon className={cn('h-4 w-4', all && 'rotate-180')} name="chevron" />
          {all ? 'Show fewer' : `Show ${more} more`}
        </button>
      ) : null}
    </>
  )
}

function Review({ review: { id, stars, words, pen, month }, admin, ref }: { review: ShownReview; admin: boolean; ref?: RefObject<HTMLLIElement | null> }) {
  return (
    <li className="py-2.5 focus:outline-none" ref={ref} tabIndex={ref ? -1 : undefined}>
      <div className="flex items-center justify-between gap-3">
        <Stars className="h-3.5 w-auto" value={stars} />
        {admin ? (
          <Link
            aria-label={`Open the review signed ${pen} in the admin, to take it down`}
            className="-my-1.5 py-1.5 text-[12px] text-ink-500 underline decoration-dotted underline-offset-2 hover:text-ink-900"
            href={`/admin/collections/reviews/${id}`}
            prefetch={false}
          >
            Admin
          </Link>
        ) : null}
      </div>
      {/* As written, line breaks and all; the clamp is only for one made of nothing else. */}
      {words ? <p className="mt-1 line-clamp-[16] whitespace-pre-line text-[15px] leading-relaxed text-ink-900 [overflow-wrap:anywhere]">{words}</p> : null}
      <p className="mt-0.5 text-[13px] text-ink-500 [overflow-wrap:anywhere]">
        <span className="font-semibold text-ink-700">{pen}</span> · {monthOf(month)}
      </p>
    </li>
  )
}

// ── Writing ──────────────────────────────────────────────────────────────────

/** The way to write one, for whoever may; a quiet way in for someone signed out. */
function Writing({ place, azeegles }: { place: MapPlace; azeegles: boolean }) {
  const { rights, rightsStatus } = useMaps()
  if (rightsStatus === 'known' && !rights.user) {
    return (
      <p className="mt-2 text-[13px] text-ink-500">
        Been here?{' '}
        <Link className={LINK} href={`/login?next=${encodeURIComponent(placeHref(place.id))}`}>
          Sign in
        </Link>{' '}
        to review it.
      </p>
    )
  }
  if (!rights.actsAs.length || isOwnPlace(place, rights.actsAs, rights.keeps)) return null
  return <Writer azeegles={azeegles} key={rights.user?.id} place={place} />
}

/** What the server saw as they arrived, to be shown back to it a minute later. */
type Stay = { token: string; player: string; /** When the minute is up, by this clock. */ until: number }

type Step =
  | { at: 'closed'; said?: 'written' | 'removed' }
  | { at: 'arriving' }
  /** `waiting` out the minute, `looking` at the end of it, or `missed`: to be tried again. */
  | { at: 'staying'; how: 'waiting' | 'looking' | 'missed'; stay: Stay }
  | { at: 'writing'; arrived: boolean }
  | { at: 'taken down' }

type Draft = { stars: number | null; words: string; pen: string }
type Wrong = { message: string; field?: string }

const draftOf = (mine: MyReview): Draft => ({ stars: mine.review?.stars ?? null, words: mine.review?.words ?? '', pen: mine.review?.pen ?? mine.pen ?? '' })

const PRESS = 'min-h-11 lg:min-h-10'
/** The box each step is written in. */
const BOX = 'mt-3 border border-sand-300 bg-sand-100/60 px-3.5 py-3.5'
/** Its heading, which is scrolled to clear of the search that floats over a wide panel. */
const HEADING = 'scroll-mt-[calc(var(--az-float,0px)+1.75rem)] font-display text-lg leading-tight text-sea-950 focus:outline-none'

function Writer({ place, azeegles }: { place: MapPlace; azeegles: boolean }) {
  const [step, setStep] = useState<Step>({ at: 'closed' })
  const [mine, setMine] = useState<MyReview | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState<ReviewAct | null>(null)
  const [wrong, setWrong] = useState<Wrong | null>(null)

  /** Counts what's been asked, so an answer to something since given up is let go. */
  const turn = useRef(0)
  const ask = (act: ReviewAct, sent: Record<string, unknown>, then: (answer: ReviewAnswer) => void, refused?: (error: unknown) => void) => {
    const mineToAnswer = ++turn.current
    setBusy(act)
    setWrong(null)
    api.review(place.id, act, sent).then(
      (answer) => {
        // What's written is written, whoever still waits for it.
        if (answer.reviews) keep(place.id, answer.reviews)
        if (mineToAnswer !== turn.current) return
        setBusy(null)
        if (answer.mine) setMine(answer.mine)
        then(answer)
      },
      (error: unknown) => {
        if (mineToAnswer !== turn.current) return
        setBusy(null)
        setWrong({ message: messageOf(error), field: error instanceof ApiError ? error.detail.field : undefined })
        refused?.(error)
      },
    )
  }

  const close = (said?: 'written' | 'removed') => {
    turn.current++
    setBusy(null)
    setWrong(null)
    setStep({ at: 'closed', said })
  }

  /** On to what they may do, by what they have here. */
  const enter = (now: MyReview) => {
    if (now.hidden) return setStep({ at: 'taken down' })
    if (!now.review && !(now.visitUntil && now.visitUntil > Date.now())) return setStep({ at: 'arriving' })
    setDraft((kept) => kept ?? draftOf(now))
    setStep({ at: 'writing', arrived: false })
  }
  const open = () => {
    if (mine) {
      setWrong(null)
      enter(mine)
    } else ask('mine', {}, (answer) => answer.mine && enter(answer.mine))
  }

  const arrive = () =>
    ask('arrive', {}, ({ stay }) => {
      if (stay) setStep({ at: 'staying', how: 'waiting', stay: { ...stay, until: Date.now() + STAY_MS } })
    })
  const finish = (stay: Stay) => {
    setStep({ at: 'staying', how: 'looking', stay })
    ask(
      'stayed',
      { token: stay.token },
      (answer) => {
        if (!answer.mine) return
        const { mine: now } = answer
        setDraft((kept) => kept ?? draftOf(now))
        setStep({ at: 'writing', arrived: true })
      },
      // Unless the stay itself is over, what was seen at its start still holds, and may be tried again.
      (error) => setStep(error instanceof ApiError && error.detail.over ? { at: 'arriving' } : { at: 'staying', how: 'missed', stay }),
    )
  }

  // The minute, by the clock on the wall and not by counting: a tab behind the game, or a phone that slept, is right
  // on its return. Leaving the page takes this away, and the check-in with it.
  const waiting = step.at === 'staying' && step.how === 'waiting' ? step.stay : null
  const finishNow = useLatest(finish)
  useEffect(() => {
    if (!waiting) return
    let cancel = () => {}
    const look = () => {
      cancel()
      const left = waiting.until - Date.now()
      if (left > 0) cancel = steadyTimeout(look, left)
      else finishNow.current(waiting)
    }
    const back = () => {
      if (document.visibilityState === 'visible') look()
    }
    look()
    document.addEventListener('visibilitychange', back)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', back)
    }
  }, [waiting, finishNow])

  // The keyboard goes along from step to step, unless the reader has taken it elsewhere on the page meanwhile.
  const box = useRef<HTMLDivElement>(null)
  const last = useRef<Step['at']>('closed')
  useEffect(() => {
    if (last.current === step.at) return
    last.current = step.at
    const active = document.activeElement
    if (active && active !== document.body && !box.current?.contains(active)) return
    const target = box.current?.querySelector<HTMLElement>('[data-lead]')
    target?.focus({ preventScroll: true })
    box.current?.scrollIntoView({ block: 'nearest' })
    // A step taller than the panel is read from its top.
    target?.scrollIntoView({ block: 'nearest' })
  }, [step.at])

  const said =
    step.at !== 'closed' || !step.said
      ? null
      : step.said === 'removed'
        ? 'Your review is gone.'
        : azeegles
          ? 'Azeegle thanks you for your five stars.'
          : 'Thank you. Your review is up.'

  const notice = wrong && !(step.at === 'writing' && wrong.field) ? (
    <Notice className="mt-3" tone="warning">
      {wrong.message}
    </Notice>
  ) : null

  return (
    <div className="scroll-mb-4" ref={box}>
      {/* Always here, so that what's put in it is read out. */}
      <div role="status">
        {said ? (
          <Notice className="mt-3" live={false} tone="success">
            {said}
          </Notice>
        ) : null}
      </div>

      {step.at === 'closed' ? (
        <>
          <TextButton aria-disabled={busy === 'mine'} className={cn(PRESS, 'mt-3 aria-disabled:opacity-60')} data-lead onClick={() => busy || open()}>
            <Icon className="h-3.5 w-3.5" name="pencil" />
            {busy === 'mine' ? 'One moment…' : mine?.review ? 'Change your review' : draft ? 'Finish your review' : 'Write a review'}
          </TextButton>
          {notice}
        </>
      ) : null}

      {step.at === 'arriving' ? (
        <div className={BOX}>
          <h3 className={HEADING} data-lead tabIndex={-1}>
            Are you there now?
          </h3>
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink-700">
            Only people who’ve been may review it. Stand at {place.name} in the game for a minute: Azeegle Maps looks when you press the button, and again when the minute is up.
          </p>
          <p className="mt-1.5 text-[13px] leading-snug text-ink-500">After that you have a week to write it.</p>
          {notice}
          <div className="mt-3 flex flex-wrap gap-2">
            <TextButton aria-disabled={busy === 'arrive'} className={cn(PRESS, 'aria-disabled:opacity-60')} onClick={() => busy || arrive()} tone="primary">
              <Icon className="h-3.5 w-3.5" name="pin" /> {busy === 'arrive' ? 'Looking for you…' : 'I’m here'}
            </TextButton>
            <TextButton className={PRESS} onClick={() => close()}>
              Not now
            </TextButton>
          </div>
        </div>
      ) : null}

      {step.at === 'staying' ? (
        <Minute how={step.how} notice={notice} onAgain={() => finish(step.stay)} onLeave={() => close()} place={place} stay={step.stay} />
      ) : null}

      {step.at === 'writing' && mine && draft ? (
        <Form
          arrived={step.arrived}
          busy={busy}
          category={place.category}
          draft={draft}
          mine={mine}
          onChange={setDraft}
          onClose={() => {
            // What was new is kept for later; a change given up is given up.
            if (mine.review) setDraft(null)
            close()
          }}
          onRemove={(then) =>
            ask(
              'remove',
              {},
              () => {
                setDraft(null)
                setStep({ at: 'closed', said: 'removed' })
              },
              then,
            )
          }
          onWrite={(review) =>
            ask('write', review, () => {
              setDraft(null)
              setStep({ at: 'closed', said: 'written' })
            })
          }
          onWrong={setWrong}
          wrong={wrong}
        />
      ) : null}

      {step.at === 'taken down' ? (
        <p className="mt-3 text-[15px] text-ink-700 focus:outline-none" data-lead tabIndex={-1}>
          An administrator took your review of this place down, so you can’t change it or write another.
        </p>
      ) : null}
    </div>
  )
}

// ── The minute ───────────────────────────────────────────────────────────────

/** Something to do there first, by the kind of place. */
function firstLine(category: PlaceCategory): string {
  if (category === 'danger') return 'Mind yourself. The minute doesn’t.'
  if (category === 'library') return 'Shh.'
  if (sellsWares(category)) return 'Have a look at what’s on offer.'
  switch (PLACE_CATEGORIES[category].group) {
    case 'stay':
      return 'Try the bed. Boots off.'
    case 'civic':
    case 'learning':
      return 'Take a number. There may not be numbers.'
    case 'transport':
      return 'Stand as if you’re waiting for something. Here, nobody will notice.'
    case 'industry':
      return 'Best not touch anything that moves.'
    case 'outdoors':
      return 'Take in the view.'
    default:
      return 'Have a look round.'
  }
}

/** What's said as the minute goes, from so many seconds in. */
const LINES: readonly [number, string][] = [
  [12, 'A minute out here is an hour and twelve in there. You’re very patient.'],
  [26, 'Jumping is fine. It doesn’t go any faster.'],
  [39, 'If anyone’s about, say hello.'],
  [51, 'Nearly. Azeegle thanks you for standing.'],
]

/** The sun's way over, in the picture's units: up from the ground on the left, down to it on the right. */
const GROUND = 82
const skyAt = (part: number): [number, number] => [24 + part * 272, GROUND - Math.sin(part * Math.PI) * 62]
const WAY = `M${Array.from({ length: 41 }, (_, index) => skyAt(index / 40).map((value) => value.toFixed(1)).join(' ')).join('L')}`

/** The minute they stand there: the sun goes over them, and the page has little to add. */
function Minute({ place, stay, how, notice, onAgain, onLeave }: { place: MapPlace; stay: Stay; how: 'waiting' | 'looking' | 'missed'; notice: ReactNode; onAgain: () => void; onLeave: () => void }) {
  const [left, setLeft] = useState(STAY_MS)
  useEffect(() => {
    if (how !== 'waiting') return
    const tick = () => setLeft(Math.max(0, stay.until - Date.now()))
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [how, stay.until])
  const seconds = how === 'waiting' ? Math.ceil(left / 1000) : 0
  const gone = STAY_MS / 1000 - seconds
  const part = gone / (STAY_MS / 1000)
  const [x, y] = skyAt(part)
  const line = LINES.filter(([from]) => gone >= from).at(-1)?.[1] ?? firstLine(place.category)
  return (
    <div className={BOX}>
      <h3 className={HEADING} data-lead tabIndex={-1}>
        There you are, <span className="[overflow-wrap:anywhere]">{stay.player}</span>.
      </h3>
      <p className="mt-1 text-[15px] leading-relaxed text-ink-700">
        {how === 'waiting' ? 'Stay for a minute. Keep this page open: it keeps time behind the game too.' : how === 'looking' ? 'That’s the minute. Checking you’re still there…' : 'The minute’s up, but it isn’t settled yet.'}
      </p>

      <div aria-hidden="true" className="relative mt-3 overflow-hidden border border-sand-300 bg-sand-50">
        <svg className="block w-full" viewBox="0 0 320 96" xmlns="http://www.w3.org/2000/svg">
          <path className="text-sand-300" d={WAY} fill="none" stroke="currentColor" strokeDasharray="1 5" strokeLinecap="round" strokeWidth={1.6} />
          <g className="motion-safe:transition-transform motion-safe:duration-1000 motion-safe:ease-linear" style={{ transform: `translate(${x}px, ${y}px)` }}>
            <svg height={26} overflow="visible" width={26} x={-13} y={-13}>
              <Sun />
            </svg>
          </g>
          <rect className="text-sand-200" fill="currentColor" height={96 - GROUND} width={320} y={GROUND} />
          <path className="text-ink-400" d={`M0 ${GROUND}H320`} stroke="currentColor" strokeWidth={1} />
        </svg>
        <div className="absolute inset-x-0 bottom-[14.6%] flex items-end justify-center gap-2.5">
          <Head name={stay.player} px={30} />
          <span className="mb-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[#fbf8f1]" style={{ background: placeColour(place) }}>
            <PlaceIcon category={place.category} className="h-3 w-3" />
          </span>
        </div>
      </div>

      <div className="mt-2.5 flex items-center gap-3">
        {/* A timer isn't read out as it ticks; half-time is, below. */}
        <p aria-label="Time left" className="font-display text-3xl leading-none text-sea-950 lining-nums tabular-nums" role="timer">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
        </p>
        <p className="min-h-[2.75em] min-w-0 flex-1 content-center text-[14px] italic leading-snug text-ink-700">{how === 'waiting' ? line : null}</p>
      </div>
      <p className="sr-only" role="status">
        {how === 'waiting' && seconds <= 30 ? 'Half a minute left.' : ''}
      </p>
      <p className="mt-2.5 border-t border-sand-300 pt-2.5 text-[14px] leading-snug text-ink-700">
        <span className="font-semibold">To think about:</span> {reviewAbout(place.category)}
      </p>
      {notice}
      <div className="mt-3 flex flex-wrap gap-2">
        {how === 'missed' ? (
          <TextButton className={PRESS} onClick={onAgain} tone="primary">
            Look again
          </TextButton>
        ) : null}
        <TextButton className={PRESS} onClick={onLeave}>
          Never mind
        </TextButton>
      </div>
    </div>
  )
}

// ── The form ─────────────────────────────────────────────────────────────────

const STAR_WORDS = ['Never again', 'Not great', 'All right', 'Good', 'I’ll be back']

/** One to five stars, a radio button each: the arrows go along them, and those up to the chosen one are filled. */
function StarField({ value, onChange, error, disabled }: { value: number | null; onChange: (stars: number) => void; error: string | null; disabled: boolean }) {
  const id = useId()
  const [over, setOver] = useState<number | null>(null)
  const lit = over ?? value ?? 0
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} data-field="stars" disabled={disabled}>
      <legend className={LABEL}>How was it?</legend>
      <div className="mt-1 flex flex-wrap items-center gap-x-3">
        <div className="-ml-2 flex" onPointerLeave={() => setOver(null)}>
          {EACH.map((index) => {
            const stars = index + 1
            return (
              <label
                className="relative flex h-11 w-11 cursor-pointer items-center justify-center text-saffron-500 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-saffron-500"
                key={stars}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setOver(stars)}
              >
                <input
                  aria-label={`${stars} ${stars === 1 ? 'star' : 'stars'}: ${STAR_WORDS[index]}`}
                  checked={value === stars}
                  className="sr-only"
                  name={id}
                  onChange={() => onChange(stars)}
                  type="radio"
                  value={stars}
                />
                <svg aria-hidden="true" className="h-8 w-8" fill={stars <= lit ? 'currentColor' : 'none'} stroke="currentColor" strokeLinejoin="round" strokeWidth={1.6} viewBox="0 0 24 24">
                  <path d={STAR} />
                </svg>
              </label>
            )
          })}
        </div>
        <span aria-hidden="true" className="text-[14px] text-ink-700">
          {lit ? STAR_WORDS[lit - 1] : null}
        </span>
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </fieldset>
  )
}

const FieldError = ({ id, children }: { id: string; children: ReactNode }) => (
  <p className="mt-1.5 text-[13px] font-medium text-coral-700" id={id} role="alert">
    {children}
  </p>
)

/** "Tuesday 5 January", in the reader's own time. */
const dayOf = (at: number): string => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

function Form({
  category,
  mine,
  draft,
  arrived,
  busy,
  wrong,
  onChange,
  onWrong,
  onWrite,
  onRemove,
  onClose,
}: {
  category: PlaceCategory
  mine: MyReview
  draft: Draft
  /** Straight from the minute. */
  arrived: boolean
  busy: ReviewAct | null
  wrong: Wrong | null
  onChange: (draft: Draft) => void
  onWrong: (wrong: Wrong | null) => void
  onWrite: (review: ReviewWords) => void
  onRemove: (refused: () => void) => void
  onClose: () => void
}) {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const [removing, setRemoving] = useState(false)
  const errorOf = (field: keyof Draft) => (wrong?.field === field ? wrong.message : null)
  const [wordsError, penError] = [errorOf('words'), errorOf('pen')]
  const length = prose(draft.words).length
  const spare = REVIEW_MAX - length

  // To whatever has to be put right.
  useEffect(() => {
    if (!wrong?.field) return
    const field = form.current?.querySelector<HTMLElement>(`[data-field="${wrong.field}"]`)
    const input = field?.matches('fieldset') ? field.querySelector<HTMLElement>('input:checked, input') : field
    input?.focus()
  }, [wrong])
  // The keyboard goes with the question, and back when the answer is no.
  const keepIt = useRef<HTMLButtonElement>(null)
  const takeAway = useRef<HTMLButtonElement>(null)
  const asked = useRef(false)
  useEffect(() => {
    if (removing) keepIt.current?.focus()
    else if (asked.current) takeAway.current?.focus()
    asked.current = removing
  }, [removing])

  const change = (part: Partial<Draft>) => {
    onChange({ ...draft, ...part })
    if (wrong) onWrong(null)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const read = readReview(draft)
    if ('field' in read) onWrong({ field: read.field, message: read.message })
    else onWrite(read.review)
  }

  return (
    <form className={BOX} noValidate onSubmit={submit} ref={form}>
      <h3 aria-describedby={`${id}-rule`} className={HEADING} data-lead tabIndex={-1}>
        {mine.review ? 'Your review' : arrived ? 'That’s the minute. How was it?' : 'Your review'}
      </h3>
      {arrived ? <p className="mt-1 text-[15px] text-ink-700">You’re checked in, and may walk about again.</p> : null}
      <p className="mt-2.5 border-l-4 border-saffron-500 bg-sand-50 px-3 py-2 text-[15px] leading-snug text-ink-900" id={`${id}-rule`}>
        {REVIEW_RULE}
      </p>

      <div className="mt-4 space-y-4">
        <StarField disabled={busy !== null} error={errorOf('stars')} onChange={(stars) => change({ stars })} value={draft.stars} />

        <div>
          <label className={LABEL} htmlFor={`${id}-words`}>
            In a few words <span className="ms-1 font-normal normal-case tracking-normal">optional</span>
          </label>
          <p className="mt-1 text-[14px] leading-snug text-ink-700" id={`${id}-about`}>
            {reviewAbout(category)}
          </p>
          <textarea
            aria-describedby={cn(`${id}-about`, wordsError && `${id}-words-error`)}
            aria-invalid={wordsError || spare < 0 ? true : undefined}
            className={cn(FIELD, 'mt-1.5 block min-h-24')}
            data-field="words"
            id={`${id}-words`}
            onChange={(event) => change({ words: event.target.value })}
            readOnly={busy !== null}
            value={draft.words}
          />
          {spare <= 60 ? (
            <p className={cn('mt-1 text-right text-[13px] tabular-nums', spare < 0 ? 'font-medium text-coral-700' : 'text-ink-500')}>
              {spare < 0 ? `${-spare} too many` : `${spare} left`}
            </p>
          ) : null}
          {wordsError ? <FieldError id={`${id}-words-error`}>{wordsError}</FieldError> : null}
        </div>

        <div>
          <label className={LABEL} htmlFor={`${id}-pen`}>
            Signed
          </label>
          <input
            aria-describedby={cn(`${id}-pen-help`, penError && `${id}-pen-error`)}
            aria-invalid={penError ? true : undefined}
            autoComplete="off"
            className={cn(FIELD, 'mt-1.5')}
            data-field="pen"
            id={`${id}-pen`}
            maxLength={PEN_MAX}
            onChange={(event) => change({ pen: event.target.value })}
            placeholder={NO_PEN}
            readOnly={busy !== null}
            type="text"
            value={draft.pen}
          />
          {penError ? <FieldError id={`${id}-pen-error`}>{penError}</FieldError> : null}
          <p className="mt-1.5 text-[13px] leading-snug text-ink-500" id={`${id}-pen-help`}>
            <span className="font-semibold text-ink-900">Make up any name you like, but don’t pose as another player, not even with a name that looks like theirs.</span>{' '}
            Readers see it and the month; admins can also see who wrote it.
          </p>
        </div>

        {!mine.review && mine.visitUntil ? (
          <p className="flex items-start gap-2 text-[13px] leading-snug text-ink-700">
            <Icon className="mt-px h-4 w-4 shrink-0 text-saffron-600" name="clock" />
            <span>
              The live map shows everyone who’s where, so a review right after a visit can give you away. Waiting a bit helps: you have until {dayOf(mine.visitUntil)}.
            </span>
          </p>
        ) : null}
      </div>

      {wrong && !wrong.field ? (
        <Notice className="mt-3" tone="warning">
          {wrong.message}
        </Notice>
      ) : null}

      {removing ? (
        <div className="mt-4 border border-sand-300 bg-sand-50 px-3 py-2.5" role="group">
          <p className="text-[15px] leading-snug text-ink-900" id={`${id}-sure`}>
            Take your review away? It can’t be brought back
            {mine.visitUntil ? ', though you may write another while your check-in lasts.' : ', and you’d have to check in again to write another.'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <TextButton aria-disabled={busy !== null} className={cn(PRESS, 'aria-disabled:opacity-60')} onClick={() => busy || onRemove(() => setRemoving(false))} tone="danger">
              <Icon className="h-3.5 w-3.5" name="trash" /> {busy === 'remove' ? 'Taking it away…' : 'Take it away'}
            </TextButton>
            <TextButton aria-describedby={`${id}-sure`} className={PRESS} disabled={busy !== null} onClick={() => setRemoving(false)} ref={keepIt}>
              Keep it
            </TextButton>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <TextButton aria-disabled={busy !== null} className={cn(PRESS, 'aria-disabled:opacity-60')} tone="primary" type="submit">
            {busy === 'write' ? 'Posting…' : mine.review ? 'Post the change' : 'Post it'}
          </TextButton>
          <TextButton className={PRESS} disabled={busy !== null} onClick={onClose}>
            {mine.review ? 'Leave it as it was' : 'Later'}
          </TextButton>
          {mine.review ? (
            <TextButton className={PRESS} disabled={busy !== null} onClick={() => setRemoving(true)} ref={takeAway} tone="danger">
              <Icon className="h-3.5 w-3.5" name="trash" /> Take it away
            </TextButton>
          ) : null}
        </div>
      )}
    </form>
  )
}
