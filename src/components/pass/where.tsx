'use client'

import { useEffect, useRef, useState } from 'react'

import { useMaps } from '@/components/maps/context'
import { useStore } from '@/components/maps/hooks'
import type { MapPlace } from '@/maps/data'
import { feedReader } from '@/maps/feed'
import type { LivePlayer, LivePlayers } from '@/maps/players'
import { DYNMAP_WORLD } from '@/maps/source'
import { blocksTo } from '@/pass/pass'

/**
 * Where the reader is, for a stamp: read from the Rulercraft map's own feed
 * by the browser, which runs no function of ours. From the players' layer
 * while that's on (src/components/maps/live.ts reads the feed again and
 * again); otherwise once as the page opens for someone who could press, and
 * again only when they ask.
 */

/** One look at who is where, through the site's /maps/feed rewrite. Null when the map doesn't answer. */
export async function lookOnce(): Promise<LivePlayer[] | null> {
  const direct = process.env.NEXT_PUBLIC_MAPS_LIVE !== 'site'
  const reader = feedReader(DYNMAP_WORLD)
  const now = Date.now()
  try {
    const response = await fetch(direct ? `/maps/feed/${reader.since(now)}` : '/maps/players', { cache: 'no-store' })
    if (!response.ok) return null
    const body: unknown = await response.json()
    const answer = (direct ? reader.take(body, now) : body) as Partial<LivePlayers> | null
    if (!answer || answer.offline || !Array.isArray(answer.players)) return null
    return answer.players.filter((player) => typeof player?.name === 'string' && typeof player.x === 'number' && typeof player.z === 'number')
  } catch {
    return null
  }
}

export type Where = { status: 'unknown' | 'looking' | 'unseen' | 'down' } | { status: 'seen'; blocks: number }

/** Those of the map's players that are the reader's. */
export const ownOf = (players: readonly LivePlayer[], names: readonly string[]): LivePlayer[] =>
  players.filter(({ name }) => names.some((own) => own.toLowerCase() === name.toLowerCase()))

/** How far the nearest of their players is from a place. */
export const nearestTo = (place: MapPlace, players: readonly LivePlayer[], names: readonly string[]): Where => {
  const mine = ownOf(players, names)
  return mine.length ? { status: 'seen', blocks: Math.min(...mine.map(({ x, z }) => blocksTo(place, [x, z]))) } : { status: 'unseen' }
}

/** Where they are by `measure`, while `wanted`: nothing is read for someone with nothing to press. */
export function useWhere(wanted: boolean, names: readonly string[], measure: (players: readonly LivePlayer[]) => Where): { where: Where; fromLayer: boolean; look: () => void } {
  const { liveStore } = useMaps()
  const live = useStore(liveStore)
  const [looked, setLooked] = useState<Where>({ status: 'unknown' })
  const fromLayer = live.status === 'live'
  const look = () => {
    setLooked({ status: 'looking' })
    void lookOnce().then((players) => setLooked(players ? measure(players) : { status: 'down' }))
  }
  const lookedFor = useRef(false)
  useEffect(() => {
    if (!wanted || fromLayer || lookedFor.current) return
    lookedFor.current = true
    look()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one look, when they first could press
  }, [wanted, fromLayer])
  return { where: fromLayer ? measure(live.players) : looked, fromLayer, look }
}

/** What's said of it, over the button. */
export function WhereLine({ where }: { where: Where }) {
  return (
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
  )
}
