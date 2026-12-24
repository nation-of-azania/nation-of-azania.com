import config from '@payload-config'
import { APIError, createLocalReq, getPayload } from 'payload'

import { changeOwnership, type OwnershipAct } from '@/lib/ownership'
import { remakeFeature } from '@/lib/remake'

/**
 * POST { place, act, player?, company? }: whose place it is (src/lib/ownership.ts).
 * Answers { owner, ownerOutside, ownerAsked, company, companyOwns,
 * companyAsked }, or { message } when refused.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ACTS = ['ask', 'withdraw', 'release', 'grant', 'decline', 'clear']

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { place?: unknown; act?: unknown; player?: unknown; company?: unknown } | null
  const id = Number(body?.place)
  if (!Number.isInteger(id) || !ACTS.includes(String(body?.act))) return Response.json({ message: 'Say which place, and what to do.' }, { status: 400 })
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  try {
    const { place, ...answer } = await changeOwnership(req, id, {
      act: body!.act,
      player: typeof body!.player === 'string' ? body!.player.slice(0, 20) : undefined,
      company: Number.isInteger(body!.company) ? body!.company : undefined,
    } as OwnershipAct)
    await remakeFeature(req, 'places', place)
    return Response.json(answer, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof APIError) return Response.json({ message: error.message }, { status: error.status })
    payload.logger.error({ err: error, msg: 'Ownership wasn’t changed' })
    return Response.json({ message: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
