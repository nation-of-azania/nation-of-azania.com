import sharp from 'sharp'

import { WORLD_LIMIT } from '@/maps/geo'
import { dynmapTileUrl, isMapName, MAPS, TILE_SIZE, voidRows } from '@/maps/source'

/**
 * One Rulercraft map tile through the site's own cache, for Azania Maps:
 *
 *   /maps/tiles/flat/2/41/58.jpg   (map, Dynmap level, column, row)
 *
 * The slippy map takes its tiles straight from the Rulercraft map
 * (src/components/maps/leaflet/tiles.ts → tileUrl), since each one asked
 * for here is a CDN request and, at a miss, a function. What still comes
 * through here: a tile reaching past a pole, whose void is cleared, and
 * the level-5 tiles the browser draws the world's sheet from when
 * /maps/sheet.webp is slow (a canvas may read only pictures of its own
 * site, and the Rulercraft map sends no CORS headers).
 *
 * The Rulercraft map serves its tiles uncached and is down now and then, so
 * the CDN keeps each tile: fresh for an hour, then refreshed in the
 * background whenever someone looks (so nobody waits on the map), and the
 * last good copy goes on answering for a month while the map errors
 * (stale-if-error). Each refresh runs this function, which Vercel's free
 * plan meters (CLAUDE.md), and building shows on the Rulercraft map only as
 * fast as its renderer gets round to it anyway, so an hour, not less.
 * Browsers keep a tile five minutes, then check back cheaply by its ETag. Ground the map hasn't drawn comes back
 * as an empty transparent tile, cached alike, so the slippy map shows its
 * own backdrop; and so does the void past the poles, which Dynmap paints
 * black in its coarser tiles: a tile reaching past one comes back as a
 * WebP with that part cleared (src/maps/source.ts → voidRows).
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const FETCH_TIMEOUT_MS = 6000

/** For browsers; the CDN follows its own header (Vercel-CDN-Cache-Control). */
const BROWSER = 'public, max-age=300'
const CDN = 'max-age=3600, stale-while-revalidate=2592000, stale-if-error=2592000'
const CACHED = { 'Cache-Control': BROWSER, 'Vercel-CDN-Cache-Control': CDN }
/**
 * The coarsest levels, each tile hundreds of chunks across, barely change
 * from one hour to the next, and the world beneath the live map is made
 * of every level-5 tile (/maps/sheet, or the browser itself when that's
 * slow): kept six hours at the CDN and in the browser, so that costs the
 * server a few hundred reads a quarter of a day, not every quarter of an
 * hour, and a reader who opens the map again that day asks for none.
 */
const COARSE_FROM_LEVEL = 4
const COARSE = {
  'Cache-Control': 'public, max-age=21600',
  'Vercel-CDN-Cache-Control': 'max-age=21600, stale-while-revalidate=2592000, stale-if-error=2592000',
}

/** A 1×1 transparent PNG. */
const EMPTY = Uint8Array.from(
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'),
)

const empty = (cached: Record<string, string>) =>
  new Response(EMPTY, {
    headers: { 'Content-Type': 'image/png', ...cached, 'X-Tile': 'unrendered' },
  })

const unavailable = (message: string) =>
  new Response(message, {
    status: 503,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '300' },
  })

const validators = (response: Response): Record<string, string> => {
  const headers: Record<string, string> = {}
  const etag = response.headers.get('ETag')
  const modified = response.headers.get('Last-Modified')
  if (etag) headers.ETag = etag
  if (modified) headers['Last-Modified'] = modified
  return headers
}

const integer = (value: string) => (/^-?\d{1,7}$/.test(value) ? Number(value) : null)

/** A tile with the rows outside [from, to) cleared to transparent: the void past a pole. */
async function clearVoid(bytes: Uint8Array, from: number, to: number): Promise<Uint8Array> {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const rowBytes = info.width * 4
  const scale = info.height / TILE_SIZE
  data.fill(0, 0, Math.round(from * scale) * rowBytes)
  data.fill(0, Math.round(to * scale) * rowBytes)
  const webp = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 82 })
    .toBuffer()
  return new Uint8Array(webp)
}

/** The map's validators for a tile changed here: told apart from the map's own, so a cache never confuses the two. */
const cleared = (headers: Record<string, string>): Record<string, string> =>
  headers.ETag ? { ...headers, ETag: headers.ETag.replace(/"$/, '-void"') } : headers

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ map: string; level: string; column: string; row: string }> },
) {
  const { map, level: levelParam, column: columnParam, row: rowParam } = await params
  const level = integer(levelParam)
  const column = integer(columnParam)
  const row = integer(rowParam.replace(/\.jpg$/, ''))
  if (!isMapName(map) || level == null || column == null || row == null) {
    return new Response('Not a map tile.', { status: 404 })
  }
  // Inside the world, at a level the map draws.
  const reach = Math.ceil((2 * WORLD_LIMIT + TILE_SIZE) / (TILE_SIZE * 2 ** level)) + 1
  if (level < 0 || level > MAPS[map].maxLevel || Math.abs(column) > reach || Math.abs(row) > reach) {
    return new Response('Not a map tile.', { status: 404 })
  }

  const cached = level >= COARSE_FROM_LEVEL ? COARSE : CACHED
  // Wholly past a pole: nothing to ask the map for.
  const { from, to } = voidRows(level, row)
  if (from >= to) return empty(cached)
  try {
    const response = await fetch(dynmapTileUrl(map, level, column, row), {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: 'no-store',
    })
    if (response.status === 404) return empty(cached)
    if (!response.ok) return unavailable(`The Rulercraft map answered ${response.status}.`)
    // A page in a picture's place (its host's notice while the map is down) is no tile: the CDN keeps the last one.
    if (!(response.headers.get('Content-Type') ?? 'image/').startsWith('image/')) {
      return unavailable('The Rulercraft map answered with something other than a picture.')
    }
    const bytes = new Uint8Array(await response.arrayBuffer())
    // Dynmap answers ground it hasn't drawn with a tiny placeholder.
    if (bytes.length <= 400) return empty(cached)
    if (from > 0 || to < TILE_SIZE) {
      return new Response(await clearVoid(bytes, from, to), {
        headers: {
          'Content-Type': 'image/webp',
          ...cached,
          ...cleared(validators(response)),
          'X-Robots-Tag': 'noindex',
        },
      })
    }
    return new Response(bytes, {
      headers: {
        'Content-Type': response.headers.get('Content-Type') ?? 'image/jpeg',
        ...cached,
        // The map's own validators, so a browser's check comes back "not modified".
        ...validators(response),
        'X-Robots-Tag': 'noindex',
      },
    })
  } catch {
    return unavailable('The Rulercraft map is not answering just now.')
  }
}
