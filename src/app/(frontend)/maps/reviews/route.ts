import config from '@payload-config'
import { APIError, createLocalReq, getPayload } from 'payload'

import { doReview } from '@/lib/reviews'
import { REVIEW_ACTS, type ReviewAct } from '@/maps/reviews'

/**
 * POST { place, act, … }: checking in at a place and reviewing it
 * (src/maps/reviews.ts → ReviewAnswer). Only ever asked by someone signed in
 * who means to write one: reading reviews comes with the place's page.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PRIVATE = { 'Cache-Control': 'private, no-store' }

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const id = Number(body?.place)
  if (!body || !Number.isInteger(id) || !REVIEW_ACTS.includes(body.act as ReviewAct)) {
    return Response.json({ message: 'Say which place, and what to do.' }, { status: 400, headers: PRIVATE })
  }
  // Without a session there's nothing to ask the database.
  if (!/(?:^|;\s*)payload-token=/.test(request.headers.get('cookie') ?? '')) return Response.json({ message: 'Sign in first.' }, { status: 401, headers: PRIVATE })
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  try {
    return Response.json(await doReview(req, id, body.act as ReviewAct, body), { headers: PRIVATE })
  } catch (error) {
    if (error instanceof APIError) return Response.json({ message: error.message, ...(error.data ?? {}) }, { status: error.status, headers: PRIVATE })
    payload.logger.error({ err: error, msg: 'A review wasn’t saved' })
    return Response.json({ message: 'Something went wrong. Try again.' }, { status: 500, headers: PRIVATE })
  }
}
