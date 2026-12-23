import config from '@payload-config'
import { APIError, createLocalReq, getPayload } from 'payload'

import { ACTS, doBusiness, type BusinessAct } from '@/lib/business'

/**
 * POST { act, … }: something a player does with their companies
 * (src/lib/business.ts). Answers { company, tie? }, or { message, field? }
 * when refused.
 *
 * GET: the registered companies the asker may put on a place of theirs, for
 * the map's editor, asked for once it's opened: { companies: [{ id, name }] }.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user) return Response.json({ companies: [] }, { headers: NO_STORE })
  const { docs } = await payload.find({
    collection: 'companies',
    where: { and: [{ keeper: { equals: user.id } }, { state: { equals: 'registered' } }] },
    sort: 'name',
    limit: 0,
    pagination: false,
    depth: 0,
    select: { name: true },
    overrideAccess: true,
  })
  return Response.json({ companies: docs.map(({ id, name }) => ({ id, name })) }, { headers: NO_STORE })
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const act = ACTS.find((name) => name === body?.act) as BusinessAct | undefined
  if (!body || !act) return Response.json({ message: 'Say what to do.' }, { status: 400 })
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  try {
    return Response.json(await doBusiness(req, act, body), { headers: NO_STORE })
  } catch (error) {
    if (error instanceof APIError) return Response.json({ message: error.message, field: (error.data as { field?: string } | null)?.field }, { status: error.status })
    payload.logger.error({ err: error, msg: 'A company wasn’t changed' })
    return Response.json({ message: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
