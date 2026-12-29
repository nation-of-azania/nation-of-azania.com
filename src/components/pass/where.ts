'use client'

import { feedReader } from '@/maps/feed'
import type { LivePlayer, LivePlayers } from '@/maps/players'
import { DYNMAP_WORLD } from '@/maps/source'

/**
 * One look at who is where, for a place's stamp: the Rulercraft map's own
 * feed through the site's /maps/feed rewrite, which runs no function of
 * ours (src/components/maps/live.ts reads it the same way, again and again,
 * while the players' layer is on; this reads it once, when asked). Null
 * when the map doesn't answer.
 */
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
