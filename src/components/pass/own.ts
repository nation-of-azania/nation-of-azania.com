'use client'

import { useSyncExternalStore } from 'react'

import type { MyReview, StayBegun } from '@/maps/reviews'
import type { HeldBook } from '@/pass/books'
import { PASS_ACT_PATH, type Pass, type PassAct, type PassAnswer, type Stamp } from '@/pass/pass'

/**
 * One's own pass, as this browser has it. /pass asks the server for it
 * each time it opens, and shows nothing until it has said; a place's page on the map never asks, and goes by
 * what's kept here from the last time (in the browser's own storage, under
 * the player's name, and used only for that player signed in), so looking
 * at a place costs no request. Every answer to a press is kept too, and
 * signing out forgets it all: the next person at this browser is another.
 */

export type Own =
  /** Not asked yet, or being asked. */
  | { status: 'asking'; pass: Pass | null }
  | { status: 'out'; pass: null }
  | { status: 'unreachable'; pass: Pass | null }
  | { status: 'here'; pass: Pass }

const KEY = 'azeegle-pass'
let own: Own = { status: 'asking', pass: null }
let read = false
const listeners = new Set<() => void>()

const isPass = (value: unknown): value is Pass => {
  const pass = value as Pass | null
  return Boolean(pass) && typeof pass === 'object' && Array.isArray(pass!.stamps) && (pass!.player === null || typeof pass!.player === 'string')
}

/** What the browser kept from last time; nothing where storage is off. */
function kept(): Pass | null {
  try {
    const said: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? 'null')
    // One kept before stamps had reviews beside them, or before there were books, has none.
    return isPass(said) ? { ...said, reviews: Array.isArray(said.reviews) ? said.reviews : [], books: Array.isArray(said.books) ? said.books : [] } : null
  } catch {
    return null
  }
}

function set(next: Own) {
  own = next
  try {
    if (next.pass) window.localStorage.setItem(KEY, JSON.stringify(next.pass))
    else if (next.status === 'out') window.localStorage.removeItem(KEY)
  } catch {
    // Storage is off: the pass is asked for again next time.
  }
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const SERVER: Own = { status: 'asking', pass: null }
const snapshot = (): Own => {
  if (!read) {
    read = true
    const pass = kept()
    if (pass) own = { status: 'asking', pass }
  }
  return own
}

export const useOwn = (): Own => useSyncExternalStore(subscribe, snapshot, () => SERVER)

export class PassError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** The map doesn't see them at the place. */
    public readonly away = false,
  ) {
    super(message)
  }
}

async function ask(init?: RequestInit): Promise<PassAnswer> {
  let response: Response
  try {
    response = await fetch(PASS_ACT_PATH, { cache: 'no-store', credentials: 'same-origin', ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : undefined })
  } catch {
    throw new PassError('Azeegle can’t be reached just now. Nothing was lost; try again.', 0)
  }
  const body = (await response.json().catch(() => null)) as (PassAnswer & { message?: string; away?: boolean }) | null
  if (!response.ok) throw new PassError(body?.message || 'Something went wrong. Try again.', response.status, body?.away === true)
  return body ?? {}
}

let asked: Promise<void> | null = null
let waiting = false
/** Whose answers still count: one that arrives after signing out is nobody's. */
let turn = 0
/** Asks the server for the pass, once however many ask at the same time. */
export function load(again = false): Promise<void> {
  if (asked && (waiting || !again)) return asked
  if (own.status !== 'here') set({ status: 'asking', pass: snapshot().pass })
  const mine = turn
  const got = (next: Own) => {
    if (mine !== turn) return
    waiting = false
    set(next)
  }
  waiting = true
  asked = ask().then(
    ({ pass }) => got(pass ? { status: 'here', pass } : { status: 'unreachable', pass: own.pass }),
    (error: unknown) => got(error instanceof PassError && error.status === 401 ? { status: 'out', pass: null } : { status: 'unreachable', pass: own.pass }),
  )
  return asked
}

/** Signed out: nothing of the pass stays in this browser. */
export function forget() {
  turn++
  asked = null
  waiting = false
  read = true
  set({ status: 'out', pass: null })
}

const today = (): string => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const withStamp = (pass: Pass, stamp: Stamp): Pass => (pass.stamps.some(({ id }) => id === stamp.id) ? pass : { ...pass, stamps: [...pass.stamps, stamp] })

export type Pressed = {
  stamp: Stamp
  /** It was in the pass all along. */
  had: boolean
  /** What they have of a review there; null where they may not review: their own place, a district, an account kept from the map. */
  mine: MyReview | null
  /** The minute has begun with this press. */
  stay: StayBegun | null
  /** The books this press handed over, and the ones it filled: sealed. One that's both is in both. */
  books: { got: HeldBook[]; sealed: HeldBook[] }
}

/** What they've made of a place, as the pass keeps it beside its stamp. */
const reviewOf = (place: number, mine: MyReview): Pass['reviews'][number] | null => {
  const until = mine.visitUntil && mine.visitUntil > Date.now() ? mine.visitUntil : null
  return mine.review || until ? { place, stars: mine.review?.stars ?? null, until } : null
}
const withReview = (pass: Pass, place: number, mine: MyReview): Pass => {
  const now = reviewOf(place, mine)
  return { ...pass, reviews: [...pass.reviews.filter((one) => one.place !== place), ...(now ? [now] : [])] }
}

/** The books as they are after a press: what the server says they had, the new ones, and the sealed ones with their seals. */
const withBooks = (pass: Pass, holds: HeldBook[], { got, sealed }: Pressed['books']): Pass => ({
  ...pass,
  // In the order they were picked up; the last word on each is the last said.
  books: [...new Map([...pass.books, ...holds, ...got, ...sealed].map((book) => [book.key, book])).values()],
})

/**
 * "I'm here": presses the stamp at a place or, with `event`, an event's.
 * `player` is who the map says is signed in, for a browser that holds no
 * pass of theirs yet.
 */
export async function press(at: { place: number } | { event: number }, player: string): Promise<Pressed> {
  const { stamp, had, mine, stay, holds, books } = await ask({ method: 'POST', body: JSON.stringify({ act: 'stamp' satisfies PassAct, ...at, day: today() }) })
  if (!stamp) throw new PassError('Something went wrong. Try again.', 500)
  // A browser that never opened the pass holds only what it has seen pressed: marked so, and /pass asks for the rest.
  let pass = withStamp(passFor([player]) ?? { player, shown: false, stamps: [], reviews: [], books: [] }, stamp)
  if (mine && 'place' in at) pass = withReview(pass, at.place, mine)
  const handed = { got: books?.got ?? [], sealed: books?.sealed ?? [] }
  pass = withBooks(pass, holds ?? [], handed)
  set({ status: own.status === 'here' ? 'here' : 'asking', pass } as Own)
  return { stamp, had: had === true, mine: mine ?? null, stay: stay ?? null, books: handed }
}

/** After they checked in, wrote, changed or removed a review: the pass's own copy of what they have there follows. */
export function noteReview(place: number, mine: MyReview, players: readonly string[]) {
  const pass = passFor(players)
  if (pass) set({ ...own, pass: withReview(pass, place, mine) } as Own)
}

/** Takes a stamp out, puts a book down, shows the pass or keeps it: the server answers with the pass as it now is. */
export async function change(act: Exclude<PassAct, 'stamp'>, sent: Record<string, unknown> = {}): Promise<void> {
  const { pass } = await ask({ method: 'POST', body: JSON.stringify({ ...sent, act }) })
  if (pass) set({ status: 'here', pass })
}

/** The pass this browser holds, if it's one of these players'. */
export function passFor(names: readonly string[]): Pass | null {
  const pass = snapshot().pass
  return pass?.player && names.some((name) => name.toLowerCase() === pass.player!.toLowerCase()) ? pass : null
}
