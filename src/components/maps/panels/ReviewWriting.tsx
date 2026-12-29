'use client'

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { prose } from '@/business/rules'
import { Sun } from '@/components/site/Flag'
import type { MapPlace } from '@/maps/data'
import { PlaceIcon } from '@/maps/icons'
import { PLACE_CATEGORIES, sellsWares, type PlaceCategory } from '@/maps/registry'
import { NO_PEN, passesFor, PEN_MAX, readReview, REVIEW_MAX, REVIEW_RULE, reviewAbout, STAY_MS, type MyReview, type ReviewAct, type ReviewWords } from '@/maps/reviews'

import { placeColour } from '../layers/PlacesLayer'
import { FIELD, LABEL, Notice, TextButton } from '../ui/chrome'
import { Head } from '../ui/Head'
import { Icon } from '../ui/icons'
import { EACH, STAR } from './Reviews'

/**
 * Writing a review, the two parts of it that take a while: the minute they
 * stand at the place, and the form. A visit (src/components/pass/Visit.tsx)
 * leads through both; the rules are src/maps/reviews.ts's.
 */

/** What the server saw as they pressed "I'm here", to be shown back to it a minute later. */
export type Stay = { token: string; player: string; /** When the minute is up, by this clock. */ until: number }

/** How it's signed: with their player's own name, a nickname, or nothing ("A visitor"); null until they've chosen. */
export type Sign = 'self' | 'nick' | 'nobody'
export type Draft = { stars: number | null; words: string; sign: Sign | null; /** The nickname, while `sign` is 'nick'. */ pen: string }
export type Wrong = { message: string; field?: string }

/** What they have, to go on from: signed as it was, or as they last signed anywhere. */
export function draftOf(mine: MyReview, player: string): Draft {
  const pen = mine.review ? (mine.review.pen ?? '') : (mine.pen ?? '')
  const sign: Sign | null = pen ? (passesFor(pen, player) ? 'self' : 'nick') : mine.review ? 'nobody' : null
  return { stars: mine.review?.stars ?? null, words: mine.review?.words ?? '', sign, pen: sign === 'nick' ? pen : '' }
}

export const PRESS = 'min-h-11 lg:min-h-10'
/** The box each step is written in. */
export const BOX = 'mt-3 border border-sand-300 bg-sand-100/60 px-3.5 py-3.5'
/** Its heading, which is scrolled to clear of the search that floats over a wide panel. */
export const HEADING = 'scroll-mt-[calc(var(--az-float,0px)+1.75rem)] font-display text-lg leading-tight text-sea-950 focus:outline-none'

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
export function Minute({ place, stay, how, notice, onAgain, onLeave }: { place: MapPlace; stay: Stay; how: 'waiting' | 'looking' | 'missed'; notice: ReactNode; onAgain: () => void; onLeave: () => void }) {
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
        {how === 'waiting' ? 'Stay a minute and you can review it too. Keep this page open: it keeps time behind the game.' : how === 'looking' ? 'That’s the minute. Checking you’re still there…' : 'The minute’s up, but it isn’t settled yet.'}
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
          The stamp will do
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

/** One way to sign: a radio button with its row to press. */
function SignWith({ name, checked, onChoose, children }: { name: string; checked: boolean; onChoose: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 border border-sand-300 bg-sand-50 px-2.5 py-1.5 text-[15px] leading-snug has-checked:border-sea-700 has-checked:bg-sea-100/50 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-saffron-500 lg:min-h-10">
      <input checked={checked} className="h-4 w-4 shrink-0 accent-sea-700" name={name} onChange={onChoose} type="radio" />
      {children}
    </label>
  )
}

const FieldError = ({ id, children }: { id: string; children: ReactNode }) => (
  <p className="mt-1.5 text-[13px] font-medium text-coral-700" id={id} role="alert">
    {children}
  </p>
)

/** "Tuesday 5 January", in the reader's own time. */
export const dayOf = (at: number): string => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

export function Form({
  category,
  mine,
  draft,
  player,
  passShown,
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
  /** The player's name it can be signed with. */
  player: string
  /** They show their pass, so their own name leads to it. */
  passShown: boolean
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
    if (!draft.sign) return onWrong({ field: 'pen', message: 'Choose how to sign it.' })
    if (draft.sign === 'nick' && !draft.pen.trim()) return onWrong({ field: 'pen', message: 'Write the nickname, or sign another way.' })
    const read = readReview({ ...draft, pen: draft.sign === 'self' ? player : draft.sign === 'nick' ? draft.pen : '' })
    if ('field' in read) onWrong({ field: read.field, message: read.message })
    else onWrite(read.review)
  }

  return (
    <form className={BOX} noValidate onSubmit={submit} ref={form}>
      <h3 aria-describedby={`${id}-rule`} className={HEADING} data-lead tabIndex={-1}>
        {mine.review ? 'Your review' : arrived ? 'That’s the minute. How was it?' : 'Your review'}
      </h3>
      {arrived ? <p className="mt-1 text-[15px] text-ink-700">You may walk about again.</p> : null}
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

        <fieldset aria-describedby={penError ? `${id}-pen-error` : undefined} data-field="pen" disabled={busy !== null}>
          <legend className={LABEL}>Signed</legend>
          <div className="mt-1.5 grid gap-1.5">
            <SignWith checked={draft.sign === 'self'} name={`${id}-sign`} onChoose={() => change({ sign: 'self' })}>
              <Head className="-my-0.5" name={player} px={22} />
              <span className="min-w-0">
                <span className="font-semibold text-ink-900 [overflow-wrap:anywhere]">{player}</span>
                <span className="text-ink-500"> · your own name{passShown ? ', which leads to your pass' : ''}</span>
              </span>
            </SignWith>
            <SignWith checked={draft.sign === 'nick'} name={`${id}-sign`} onChoose={() => change({ sign: 'nick' })}>
              <Icon className="h-[18px] w-[18px] shrink-0 text-ink-500" name="pencil" />
              <span className="font-semibold text-ink-900">A nickname</span>
            </SignWith>
            {draft.sign === 'nick' ? (
              <div className="pb-1 ps-9">
                <input
                  aria-describedby={`${id}-pen-help`}
                  aria-invalid={penError ? true : undefined}
                  aria-label="The nickname"
                  autoComplete="off"
                  // Chosen a moment ago, so the keyboard is expected here.
                  autoFocus={!mine.review?.pen}
                  className={FIELD}
                  id={`${id}-pen`}
                  maxLength={PEN_MAX}
                  onChange={(event) => change({ pen: event.target.value })}
                  readOnly={busy !== null}
                  type="text"
                  value={draft.pen}
                />
                <p className="mt-1 text-[13px] leading-snug text-ink-500" id={`${id}-pen-help`}>
                  Any name but another player’s, or one made to look like theirs.
                </p>
              </div>
            ) : null}
            <SignWith checked={draft.sign === 'nobody'} name={`${id}-sign`} onChoose={() => change({ sign: 'nobody' })}>
              <Icon className="h-[18px] w-[18px] shrink-0 text-ink-500" name="user" />
              <span>
                <span className="font-semibold text-ink-900">{NO_PEN}</span>
                <span className="text-ink-500"> · no name</span>
              </span>
            </SignWith>
          </div>
          {penError ? <FieldError id={`${id}-pen-error`}>{penError}</FieldError> : null}
        </fieldset>

        {!mine.review && mine.visitUntil ? (
          <p className="flex items-start gap-2 text-[13px] leading-snug text-ink-700">
            <Icon className="mt-px h-4 w-4 shrink-0 text-saffron-600" name="clock" />
            <span>
              No hurry: you can write it until {dayOf(mine.visitUntil)}.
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
            {mine.visitUntil ? ', though you may write another this week.' : ', and to write another you’d stay a minute there again.'}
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
