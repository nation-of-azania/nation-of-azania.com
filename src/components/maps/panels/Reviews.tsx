'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react'

import { cn } from '@/blocks/components/shared'
import { prose } from '@/business/rules'
import type { MapPlace } from '@/maps/data'
import { ICONS, PlaceIcon } from '@/maps/icons'
import { isReviewable, mayReply, readReply, REPLY_MAX, STARS_MAX, type PlaceReviews, type ShownReview } from '@/maps/reviews'
import { passHref } from '@/pass/pass'

import { api, messageOf } from '../api'
import { useMaps } from '../context'
import { createStore, useStore } from '../hooks'
import { placeColour } from '../layers/PlacesLayer'
import { FIELD, TextButton } from '../ui/chrome'
import { HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'
import { ComingText, ComingWords, type Coming } from './coming'
import { PanelSection } from './shared'

/**
 * What players say of a place: its stars and the newest reviews, each with
 * the place's answer under it where whoever runs it has given one
 * (src/maps/reviews.ts has the rules). Reading asks for nothing, since the
 * reviews come with the page. Writing one is part of a visit
 * (src/components/pass/Visit.tsx, over this section); answering is here,
 * for whoever runs the place, and asks only when they post.
 */

// ── The reviews as they now stand ────────────────────────────────────────────

/** What this tab was answered after a change, by place: the cached page may be from before it. */
const answered = createStore<ReadonlyMap<number, PlaceReviews>>(new Map())
export const keep = (place: number, reviews: PlaceReviews) => answered.set(new Map(answered.get()).set(place, reviews))

/** The later of the page's own and this tab's. */
function useReviews(place: number, served: Coming<PlaceReviews>): Coming<PlaceReviews> {
  const kept = useStore(answered).get(place)
  return kept && (!served || kept.at > served.at) ? kept : served
}

// ── Stars ────────────────────────────────────────────────────────────────────

/** The landmark's star, on the icons' grid of 24; its points reach from 3.2 to 20.8 across. */
export const STAR = ICONS.landmark.d
export const EACH = Array.from({ length: STARS_MAX }, (_, index) => index)

/** Five stars in a row, `value` of them filled, to the tenth: outlined where they aren't, so they don't go by colour alone. */
export function Stars({ value, className }: { value: number; className?: string }) {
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
  'What players say of what’s on offer here and how their visit went, not of how it’s built. Each of them stood here for a minute first: Azeegle Maps looked. They sign with their own name, a nickname or nothing, and whoever runs the place may answer.'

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
            <List place={place} reviews={reviews} />
          </div>
        ) : (
          <>
            <p className="text-[15px]">
              <ComingWords width="9rem" />
            </p>
            <ComingText className="mt-2 text-[15px] leading-relaxed" lines={2} />
          </>
        )}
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

function List({ place, reviews: { reviews, count, azeegles } }: { place: MapPlace; reviews: PlaceReviews }) {
  const { rights } = useMaps()
  const [all, setAll] = useState(false)
  const next = useRef<HTMLLIElement>(null)
  if (!reviews.length) return null
  const shown = all ? reviews : reviews.slice(0, FEW)
  const more = reviews.length - FEW
  const answers = rights.user !== null && mayReply(place, rights.actsAs, rights.keeps, azeegles, rights.admin)
  return (
    <>
      <ul className="mt-2 divide-y divide-sand-300/70">
        {shown.map((review, index) => (
          <Review admin={rights.admin} answers={answers} key={review.id} place={place} ref={index === FEW ? next : undefined} review={review} />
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

function Review({ review, place, admin, answers, ref }: { review: ShownReview; place: MapPlace; admin: boolean; /** The reader runs the place, and may answer. */ answers: boolean; ref?: RefObject<HTMLLIElement | null> }) {
  const { id, stars, words, pen, month, by, reply } = review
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
        {by?.pass ? (
          // Signed with their own name by someone who shows their pass: the name is the way to it.
          <Link aria-label={`${by.name}: see their Azeegle Pass`} className="-my-2 inline-block py-2 font-semibold text-sea-700 underline decoration-sea-700/40 underline-offset-2 hover:text-sea-900 hover:decoration-current" href={passHref(by.name)} prefetch={false}>
            {by.name}
          </Link>
        ) : (
          <span className="font-semibold text-ink-700">{pen}</span>
        )}{' '}
        · {monthOf(month)}
      </p>
      {reply || answers ? <Answer answers={answers} key={reply?.words ?? ''} place={place} reply={reply} review={review} /> : null}
    </li>
  )
}

// ── The place's answer ───────────────────────────────────────────────────────

/**
 * What the place says back, once, under the review it answers: set in from
 * it under the place's own mark, smaller than the review, so the review
 * stays the thing and nothing reads as a thread. Whoever runs the place
 * writes it here, changes it or takes it back.
 */
function Answer({ review, reply, place, answers }: { review: ShownReview; reply: ShownReview['reply']; place: MapPlace; answers: boolean }) {
  const id = useId()
  const [writing, setWriting] = useState(false)
  const [words, setWords] = useState(reply?.words ?? '')
  const [busy, setBusy] = useState<'reply' | 'unreply' | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const closed = useRef(false)
  useEffect(() => {
    if (writing) field.current?.focus()
    else if (closed.current) opener.current?.focus()
    closed.current = writing
  }, [writing])

  const send = (act: 'reply' | 'unreply', sent: Record<string, unknown>) => {
    setBusy(act)
    setWrong(null)
    api.review(place.id, act, { review: review.id, ...sent }).then(
      (answer) => {
        setBusy(null)
        setWriting(false)
        if (answer.reviews) keep(place.id, answer.reviews)
      },
      (error: unknown) => {
        setBusy(null)
        setWrong(messageOf(error))
      },
    )
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const read = readReply(words)
    if ('message' in read) setWrong(read.message)
    else send('reply', { words: read.words })
  }
  const spare = REPLY_MAX - prose(words).length
  const SMALL = '-my-1 inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold focus-visible:outline-saffron-500 disabled:opacity-60 lg:min-h-8'
  const QUIET = 'text-sea-700 hover:text-sea-900'
  const mark = (
    <span aria-hidden="true" className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[#fbf8f1]" style={{ background: placeColour(place) }}>
      <PlaceIcon category={place.category} className="h-2.5 w-2.5" />
    </span>
  )

  if (writing) {
    return (
      <form className="mt-2 ms-3 border-s-2 border-sand-300 ps-3" noValidate onSubmit={submit}>
        <label className="flex items-start gap-1.5 text-[13px] font-semibold text-ink-700" htmlFor={`${id}-words`}>
          {mark}
          <span className="[overflow-wrap:anywhere]">{place.name} answers</span>
        </label>
        <textarea
          aria-describedby={cn(`${id}-about`, wrong && `${id}-wrong`)}
          aria-invalid={wrong || spare < 0 ? true : undefined}
          className={cn(FIELD, 'mt-1.5 block min-h-20 text-[14px]')}
          id={`${id}-words`}
          onChange={(event) => {
            setWords(event.target.value)
            setWrong(null)
          }}
          readOnly={busy !== null}
          ref={field}
          value={words}
        />
        <p className="mt-1 flex justify-between gap-3 text-[13px] text-ink-500">
          <span id={`${id}-about`}>One answer, in the place’s name. Readers see it under this review.</span>
          <span className={cn('shrink-0 tabular-nums', spare < 0 && 'font-medium text-coral-700')}>{spare < 0 ? `${-spare} too many` : spare <= 60 ? `${spare} left` : null}</span>
        </p>
        {wrong ? (
          <p className="mt-1 text-[13px] font-medium text-coral-700" id={`${id}-wrong`} role="alert">
            {wrong}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-2">
          <TextButton aria-disabled={busy !== null} className="min-h-11 aria-disabled:opacity-60 lg:min-h-10" tone="primary" type="submit">
            {busy === 'reply' ? 'Posting…' : reply ? 'Post the change' : 'Post the answer'}
          </TextButton>
          <TextButton
            className="min-h-11 lg:min-h-10"
            disabled={busy !== null}
            onClick={() => {
              setWords(reply?.words ?? '')
              setWrong(null)
              setWriting(false)
            }}
          >
            {reply ? 'Leave it as it was' : 'Not now'}
          </TextButton>
        </div>
      </form>
    )
  }
  if (!reply) {
    return (
      <p className="mt-1">
        <button className={cn(SMALL, QUIET)} onClick={() => setWriting(true)} ref={opener} type="button">
          <Icon className="h-3.5 w-3.5" name="pencil" /> Answer for {place.name}
        </button>
      </p>
    )
  }
  return (
    <div className="mt-2 ms-3 border-s-2 border-sand-300 ps-3">
      <p className="flex items-start gap-1.5 text-[13px] text-ink-500">
        {mark}
        <span className="[overflow-wrap:anywhere]">
          <span className="font-semibold text-ink-700">{place.name}</span> answered · {monthOf(reply.month)}
        </span>
      </p>
      <p className="mt-0.5 whitespace-pre-line text-[14px] leading-relaxed text-ink-700 [overflow-wrap:anywhere]">{reply.words}</p>
      {answers ? (
        <p className="mt-0.5 flex flex-wrap items-center gap-x-4">
          <button className={cn(SMALL, QUIET)} disabled={busy !== null} onClick={() => setWriting(true)} ref={opener} type="button">
            Change the answer
          </button>
          <button className={cn(SMALL, 'text-coral-700 underline decoration-dotted underline-offset-2 hover:decoration-solid')} disabled={busy !== null} onClick={() => send('unreply', {})} type="button">
            {busy === 'unreply' ? 'Taking it back…' : 'Take it back'}
          </button>
          {wrong ? (
            <span className="text-[13px] font-medium text-coral-700" role="alert">
              {wrong}
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  )
}
