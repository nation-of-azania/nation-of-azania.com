import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { APIError, createLocalReq, getPayload } from 'payload'

import { describe, type Described } from '@/lib/describe'
import { abroadPageOf } from '@/maps/photos'
import { abroadHref, townHref } from '@/maps/url'

/**
 * POST { town, about }: a town's description (src/lib/describe.ts), `town`
 * as its photos' owner is named: { kind: 'town', id } or { kind:
 * 'abroad-town', id, slug }. Answers { about }, or { message } when refused,
 * and has the town's page made again.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function described(value: unknown): Described | null {
  const own = value as { kind?: unknown; id?: unknown } | null
  if (own?.kind === 'town') return Number.isInteger(own.id) ? { kind: 'town', id: own.id as number } : null
  const owner = abroadPageOf(value)?.owner
  return owner?.kind === 'abroad-town' ? owner : null
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { town?: unknown; about?: unknown } | null
  const town = described(body?.town)
  if (!town || typeof body?.about !== 'string') return Response.json({ message: 'Say which town, and what it’s like.' }, { status: 400 })
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  try {
    const { about, slug } = await describe(req, town, body.about)
    revalidatePath(town.kind === 'town' ? townHref(slug) : abroadHref(slug))
    return Response.json({ about }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof APIError) return Response.json({ message: error.message }, { status: error.status })
    payload.logger.error({ err: error, msg: 'A town’s description wasn’t saved' })
    return Response.json({ message: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
