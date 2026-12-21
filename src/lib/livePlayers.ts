import { Agent, get } from 'node:https'

import { feedReader, siegeUpdatesOf } from '@/maps/feed'
import type { LivePlayers } from '@/maps/players'
import { DYNMAP_URL, DYNMAP_WORLD } from '@/maps/source'

import { demoPlayers, warDemo } from './warDemo'

/**
 * Who is on the Rulercraft server and where, read from its map's live feed
 * on the server (src/maps/feed.ts): for the battle tracker, at its own pace,
 * and for /maps/players and /maps/players/live, which only the war demo on
 * one's own machine still asks. The map in the browser reads the feed itself,
 * through the /maps/feed rewrite (next.config.ts), so watching it costs this
 * site's functions nothing (src/components/maps/live.ts).
 */

const FETCH_TIMEOUT_MS = 4000

export { siegeUpdatesOf }

/**
 * One connection to the map, kept open between readings. fetch drops an idle
 * one after four seconds, so at the battle tracker's pace every reading
 * opened a new one, and its TLS handshake cost three times the CPU of the
 * reading itself (1.5 ms a reading kept open, 5 ms opened anew). The map's
 * server keeps it open for longer than the tracker's quiet pace.
 */
const agent = new Agent({ keepAlive: true, maxSockets: 2, timeout: 60_000 })

/** The map's answer at `url` as JSON, over the kept connection; once more on a new one if the map had just closed it. */
function readJson(url: string, retried = false): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = get(url, { agent, headers: { 'User-Agent': 'AzaniaMaps (+https://nation-of-azania.vercel.app/maps)', Accept: 'application/json' } }, (response) => {
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error(`The map answered ${response.statusCode}`))
        return
      }
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('error', reject)
      response.on('end', () => {
        clearTimeout(timer)
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        } catch (error) {
          reject(error)
        }
      })
    })
    const timer = setTimeout(() => request.destroy(new Error('The map took too long')), FETCH_TIMEOUT_MS)
    request.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timer)
      // A kept connection the map closed just as it was asked again: Node's advice is to ask once more.
      if (request.reusedSocket && error.code === 'ECONNRESET' && !retried) resolve(readJson(url, true))
      else reject(error)
    })
  })
}

/** One feed, read from where it left off, keeping the latest of every siege it has carried (src/maps/feed.ts); the battle tracker keeps its own. */
export function feed() {
  const reader = feedReader(DYNMAP_WORLD)
  return async function read(): Promise<LivePlayers> {
    if (warDemo()) return demoPlayers(Date.now())
    const now = Date.now()
    try {
      return reader.take(await readJson(`${DYNMAP_URL}/up/world/${DYNMAP_WORLD}/${reader.since(now)}`), now)
    } catch {
      return { at: now, online: null, players: [], offline: true }
    }
  }
}

/** A reader that reads at most once per `everyMs` and shares a read in flight. */
export function playersReader(everyMs: number): () => Promise<LivePlayers> {
  const read = feed()
  let last: { at: number; body: LivePlayers } | null = null
  let pending: Promise<LivePlayers> | null = null
  return async () => {
    if (!last || Date.now() - last.at >= everyMs) {
      pending ??= read().finally(() => {
        pending = null
      })
      const body = await pending
      last = { at: Date.now(), body }
    }
    return last.body
  }
}

/** The answer, with the CDN told how long to share it: `live` while the map answers, `down` while it doesn't. */
export function playersResponse(body: LivePlayers, cdn: { live: string; down: string }): Response {
  return Response.json(body, {
    headers: {
      'Cache-Control': 'no-store',
      'Vercel-CDN-Cache-Control': body.offline ? cdn.down : cdn.live,
      'X-Robots-Tag': 'noindex',
    },
  })
}
