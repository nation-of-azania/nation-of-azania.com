'use client'

import { useEffect, useMemo } from 'react'

import { feedReader } from '@/maps/feed'
import { LIVE_PLAYERS_EVERY_MS, PLAYERS_EVERY_MS, type LivePlayer, type LivePlayers, type LiveSiege } from '@/maps/players'
import { DYNMAP_WORLD } from '@/maps/source'

import { createStore, type Store } from './hooks'
import { HIDDEN_FOR_MS, steadyTimeout, UNTOUCHED_FOR_MS } from './steady'

/**
 * Who is online, as the map in the browser has it: the Rulercraft map's
 * live feed, read by the browser itself through the site's /maps/feed
 * rewrite (next.config.ts) and made sense of here (src/maps/feed.ts), so
 * watching costs the site's functions nothing; every few seconds while the
 * players layer is on, in sight or (for a while) out of it, and not at all
 * otherwise; more often in the war view (`fast`). With the war demo on
 * one's own machine it's the site's /maps/players instead, which makes the
 * demo's battle up. The answer lives in a small store rather than
 * React state, so only what shows it — the heads on the map, the count —
 * follows it, and nothing else on the page re-renders for a poll. Nothing
 * is written anywhere: the positions are gone when the tab is.
 */

export type LiveState = {
  players: LivePlayer[]
  /** Everyone on the server, shown on the map or not; null until the first answer, or while the map is down. */
  online: number | null
  /** When the server answered, in ms since the epoch. */
  at: number
  /** 'asking' until the first answer; 'down' while the Rulercraft map isn't answering; 'resting' once nobody has touched the page for a while. */
  status: 'off' | 'asking' | 'live' | 'down' | 'resting'
  /** How often the feed is asked just now, in ms: a head glides from one reading to the next over this. */
  every: number
  /** The sieges as their markers were last rewritten, which the feed carries too (./war.ts takes them up); empty when it carried none. */
  sieges: LiveSiege[]
}

/** What counts as somebody being there. */
const TOUCHES = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const

const OFF: LiveState = { players: [], online: null, at: 0, status: 'off', every: PLAYERS_EVERY_MS, sieges: [] }
/** While the map is down, each ask waits twice as long as the last, up to this. */
const LONGEST_WAIT_MS = 60_000

const isPlayer = (value: unknown): value is LivePlayer => {
  const player = value as LivePlayer
  return (
    Boolean(player) &&
    typeof player.name === 'string' &&
    typeof player.x === 'number' &&
    typeof player.y === 'number' &&
    typeof player.z === 'number'
  )
}

const stat = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)

/** A siege as the route passes it on, with what the war needs of it there: anything less is left out. */
const isLiveSiege = (value: unknown): value is LiveSiege => {
  const siege = value as LiveSiege
  return (
    Boolean(siege) &&
    typeof siege.townId === 'string' &&
    typeof siege.markedAt === 'number' &&
    typeof siege.attacker === 'string' &&
    typeof siege.defender === 'string' &&
    Array.isArray(siege.at) &&
    typeof siege.at[0] === 'number' &&
    typeof siege.at[1] === 'number' &&
    typeof siege.battle === 'boolean'
  )
}

/** The answer as the route gives it, with anything odd left out rather than trusted; health and armour null where an older answer has none. */
function readAnswer(body: unknown, every: number): LiveState {
  const answer = (body ?? {}) as Partial<LivePlayers>
  if (answer.offline) return { players: [], online: null, at: Date.now(), status: 'down', every, sieges: [] }
  return {
    players: Array.isArray(answer.players)
      ? answer.players.filter(isPlayer).map((player) => ({ ...player, health: stat(player.health), armor: stat(player.armor) }))
      : [],
    online: typeof answer.online === 'number' ? answer.online : null,
    at: typeof answer.at === 'number' ? answer.at : Date.now(),
    status: 'live',
    every,
    sieges: Array.isArray(answer.sieges) ? answer.sieges.filter(isLiveSiege) : [],
  }
}

/**
 * Polls the live feed while `enabled`: one request at a time, the next
 * scheduled only once the last has answered, so a slow answer never
 * stacks; waits longer and longer while the map is down. It goes on while
 * the tab is out of sight (behind the game, or shared in a call), on a
 * clock a hidden tab doesn't slow (./steady.ts), for up to HIDDEN_FOR_MS,
 * and asks at once when it's back in sight. With nobody touching the page
 * it rests sooner (UNTOUCHED_FOR_MS) and says so, with no heads left on the
 * map to go stale, until the next touch.
 */
export function useLivePlayers(enabled: boolean, { fast = false }: { fast?: boolean } = {}): Store<LiveState> {
  const store = useMemo(() => createStore<LiveState>(OFF), [])
  useEffect(() => {
    const every = fast ? LIVE_PLAYERS_EVERY_MS : PLAYERS_EVERY_MS
    // The feed itself through the rewrite, read from where the last reading left off; or the site's own, for the demo.
    const direct = process.env.NEXT_PUBLIC_MAPS_LIVE !== 'site'
    const reader = feedReader(DYNMAP_WORLD)
    const urlOf = (now: number) => (direct ? `/maps/feed/${reader.since(now)}` : fast ? '/maps/players/live' : '/maps/players')
    if (!enabled) {
      store.set(OFF)
      return
    }
    // Switching between the feeds keeps the heads where they are until the other answers.
    store.set(store.get().status === 'off' ? { ...OFF, status: 'asking', every } : { ...store.get(), every })
    let cancelled = false
    let inFlight = false
    let wait = every
    let cancelTimer: (() => void) | null = null
    let hiddenSince = document.visibilityState === 'visible' ? null : Date.now()
    let touchedAt = Date.now()
    const untouchedFor = fast ? HIDDEN_FOR_MS : UNTOUCHED_FOR_MS
    // Out of sight or untouched for long enough, the feed rests until the tab is back or somebody is.
    const resting = () => {
      const now = Date.now()
      return (hiddenSince !== null && now - hiddenSince > HIDDEN_FOR_MS) || now - touchedAt > untouchedFor
    }
    let rested = false
    const rest = () => {
      if (rested) return
      rested = true
      store.set({ ...OFF, status: 'resting', every })
    }
    const wake = () => {
      if (rested) store.set({ ...OFF, status: 'asking', every })
      rested = false
      wait = every
      void poll()
    }

    // When the last ask went out: the next goes out a beat after it, not a beat after its answer, so the asks keep
    // time with the heads' glide (a beat long) and an answer's own delay isn't added to every reading.
    let askedAt = 0
    const schedule = () => {
      cancelTimer?.()
      cancelTimer = null
      if (cancelled) return
      if (resting()) rest()
      else cancelTimer = steadyTimeout(poll, Math.max(0, wait - (Date.now() - askedAt)))
    }
    const poll = async () => {
      if (cancelled || inFlight) return
      if (resting()) {
        rest()
        return
      }
      inFlight = true
      askedAt = Date.now()
      try {
        const now = Date.now()
        const response = await fetch(urlOf(now), { cache: 'no-store' })
        if (!response.ok) throw new Error(`The feed answered ${response.status}`)
        const body: unknown = await response.json()
        const next = readAnswer(direct ? reader.take(body, now) : body, every)
        if (cancelled) return
        store.set(next)
        wait = next.status === 'down' ? Math.min(Math.max(wait, every) * 2, LONGEST_WAIT_MS) : every
      } catch {
        if (cancelled) return
        store.set({ players: [], online: null, at: Date.now(), status: 'down', every, sieges: [] })
        wait = Math.min(Math.max(wait, every) * 2, LONGEST_WAIT_MS)
      } finally {
        inFlight = false
        schedule()
      }
    }
    // Back in sight: ask at once, and the clock out of sight starts again next time.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        hiddenSince = null
        touchedAt = Date.now()
        wake()
      } else hiddenSince ??= Date.now()
    }
    const onTouch = () => {
      touchedAt = Date.now()
      if (rested) wake()
    }
    document.addEventListener('visibilitychange', onVisibility)
    for (const touch of TOUCHES) window.addEventListener(touch, onTouch, { passive: true, capture: true })
    void poll()
    return () => {
      cancelled = true
      cancelTimer?.()
      document.removeEventListener('visibilitychange', onVisibility)
      for (const touch of TOUCHES) window.removeEventListener(touch, onTouch, { capture: true })
      // Nothing cleared here: turned off, the next run clears the heads; switched between feeds, they stay.
    }
  }, [enabled, fast, store])
  return store
}
