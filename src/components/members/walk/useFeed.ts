'use client'

import { useEffect, useRef, useState } from 'react'

import { feedReader } from '@/maps/feed'
import type { LivePlayer } from '@/maps/players'
import { DYNMAP_WORLD } from '@/maps/source'

/**
 * Who is on the server and where, for the walk (./Walk.tsx): the feed the
 * map itself reads, through the same rewrite (src/components/maps/live.ts),
 * so it runs no function of ours; but every read is one of the month's
 * million CDN requests, so it's kept shorter than the map's. Nothing is
 * asked while the tab is hidden: it asks at once when it's back, which is
 * all a walk made in another window needs. A list left open rests after a
 * few minutes, until somebody touches the page.
 */

export type Feed = {
  players: LivePlayer[]
  /** 'asking' until the first answer; 'down' while the Rulercraft map isn't answering; 'resting' once nobody has touched the list for a while. */
  status: 'asking' | 'live' | 'down' | 'resting'
  /** Counts the answers, so that two alike are still told apart. */
  reading: number
}

const RESTS_AFTER_MS = 4 * 60_000
const LONGEST_WAIT_MS = 30_000
const TOUCHES = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const

/** Reads every `every` ms while it's a number; not at all when null. `rests`: gives up once nobody has touched the page for a while. */
export function useFeed(every: number | null, { rests = false }: { rests?: boolean } = {}): Feed {
  const [feed, setFeed] = useState<Feed>({ players: [], status: 'asking', reading: 0 })
  const reader = useRef<ReturnType<typeof feedReader> | null>(null)

  useEffect(() => {
    if (every === null) return
    reader.current ??= feedReader(DYNMAP_WORLD)
    const { since, take } = reader.current
    let over = false
    let asking = false
    let resting = false
    let wait = every
    let touchedAt = Date.now()
    let timer: number | undefined

    const next = (ms: number) => {
      window.clearTimeout(timer)
      if (!over && document.visibilityState === 'visible') timer = window.setTimeout(ask, ms)
    }
    async function ask() {
      if (over || asking || document.visibilityState !== 'visible') return
      if (rests && Date.now() - touchedAt > RESTS_AFTER_MS) {
        resting = true
        setFeed((last) => ({ ...last, players: [], status: 'resting' }))
        return
      }
      asking = true
      const askedAt = Date.now()
      try {
        const response = await fetch(`/maps/feed/${since(askedAt)}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
        if (!response.ok) throw new Error(`The feed answered ${response.status}`)
        const { players } = take(await response.json(), askedAt)
        if (over) return
        wait = every!
        setFeed((last) => ({ players, status: 'live', reading: last.reading + 1 }))
      } catch {
        if (over) return
        wait = Math.min(wait * 2, LONGEST_WAIT_MS)
        setFeed((last) => ({ players: [], status: 'down', reading: last.reading + 1 }))
      } finally {
        asking = false
        next(Math.max(0, wait - (Date.now() - askedAt)))
      }
    }
    const back = () => {
      if (document.visibilityState !== 'visible') return
      touchedAt = Date.now()
      wait = every
      void ask()
    }
    const touched = () => {
      touchedAt = Date.now()
      if (!resting) return
      resting = false
      setFeed((last) => ({ ...last, status: 'asking' }))
      void ask()
    }
    document.addEventListener('visibilitychange', back)
    for (const touch of TOUCHES) window.addEventListener(touch, touched, { passive: true, capture: true })
    timer = window.setTimeout(ask, 0)
    return () => {
      over = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      for (const touch of TOUCHES) window.removeEventListener(touch, touched, { capture: true })
    }
  }, [every, rests])

  return feed
}
