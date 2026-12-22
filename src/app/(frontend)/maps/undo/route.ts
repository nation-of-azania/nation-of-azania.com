import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'

import { hasRole } from '@/access'
import { undoWork } from '@/lib/undoWork'

/** POST { user, days }: undoes an account's work on the map over so many days (src/lib/undoWork.ts). Admins only. */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user || !hasRole(user, 'admin')) return Response.json({ message: 'Only administrators may do this.' }, { status: 403 })
  const body = (await request.json().catch(() => null)) as { user?: unknown; days?: unknown } | null
  const id = Number(body?.user)
  const days = Number(body?.days)
  if (!Number.isInteger(id) || !(days > 0 && days <= 3650)) return Response.json({ message: 'Say whose work, and how far back.' }, { status: 400 })
  const undone = await undoWork(payload, id, new Date(Date.now() - days * 86_400_000), user.id)
  revalidatePath('/(frontend)/maps', 'layout')
  return Response.json(undone, { headers: { 'Cache-Control': 'no-store' } })
}
