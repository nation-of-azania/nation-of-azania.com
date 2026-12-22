import { govsecFor } from '@/lib/govsecReader'

/**
 * Azeegle GovSec's report (src/govsec/report.ts), for its layer on Azeegle
 * Maps: `{ report }`, as far as the reader is cleared; `report` is null
 * until the watch has made one. To anyone else there's nothing here. Never
 * cached anywhere.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }

export async function GET(request: Request) {
  const found = await govsecFor(request.headers)
  if (!found) return new Response('Not found', { status: 404, headers: PRIVATE })
  return Response.json({ report: found.report }, { headers: PRIVATE })
}
