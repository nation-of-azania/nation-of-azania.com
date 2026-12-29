'use client'

import { useSyncExternalStore } from 'react'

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
    return isPass(said) ? said : null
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

/** Presses the stamp at a place. `player` is who the map says is signed in, for a browser that holds no pass of theirs yet. */
export async function press(place: number, player: string): Promise<{ stamp: Stamp; had: boolean }> {
  const { stamp, had } = await ask({ method: 'POST', body: JSON.stringify({ act: 'stamp' satisfies PassAct, place, day: today() }) })
  if (!stamp) throw new PassError('Something went wrong. Try again.', 500)
  const mine = passFor([player])
  // A browser that never opened the pass holds only what it has seen pressed: marked so, and /pass asks for the rest.
  set({ status: own.status === 'here' ? 'here' : 'asking', pass: withStamp(mine ?? { player, shown: false, stamps: [] }, stamp) } as Own)
  return { stamp, had: had === true }
}

/** Takes a stamp out, shows the pass or keeps it: the server answers with the pass as it now is. */
export async function change(act: Exclude<PassAct, 'stamp'>, sent: Record<string, unknown> = {}): Promise<void> {
  const { pass } = await ask({ method: 'POST', body: JSON.stringify({ ...sent, act }) })
  if (pass) set({ status: 'here', pass })
}

/** The pass this browser holds, if it's one of these players'. */
export function passFor(names: readonly string[]): Pass | null {
  const pass = snapshot().pass
  return pass?.player && names.some((name) => name.toLowerCase() === pass.player!.toLowerCase()) ? pass : null
}
