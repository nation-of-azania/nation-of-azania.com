import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { APIError, createLocalReq, getPayload, type PayloadRequest } from 'payload'

import { doPass, ownPass } from '@/lib/pass'
import { PASS_ACTS, type PassAct, type PassAnswer } from '@/pass/pass'
import type { User } from '@/payload-types'

/**
 * One's own Azeegle Pass (src/pass/pass.ts → PassAnswer): GET reads it, POST
 * { act, … } stamps it, takes a stamp out, shows or hides it. Only ever
 * asked by someone signed in: a shown pass is a page of its own.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'private, no-store' }

async function answer(request: Request, ask: (req: PayloadRequest) => Promise<PassAnswer>): Promise<Response> {
  // Without a session there's nothing to ask the database.
  if (!/(?:^|;\s*)payload-token=/.test(request.headers.get('cookie') ?? '')) return Response.json({ message: 'Sign in first.' }, { status: 401, headers })
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  try {
    return Response.json(await ask(await createLocalReq({ user: user ?? undefined }, payload)), { headers })
  } catch (error) {
    if (error instanceof APIError) return Response.json({ message: error.message, ...(error.data ?? {}) }, { status: error.status, headers })
    payload.logger.error({ err: error, msg: 'Azeegle Pass couldn’t answer' })
    return Response.json({ message: 'Something went wrong. Try again.' }, { status: 500, headers })
  }
}

export const GET = (request: Request) => answer(request, ownPass)

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body || !PASS_ACTS.includes(body.act as PassAct)) return Response.json({ message: 'Say what to do.' }, { status: 400, headers })
  return answer(request, async (req) => {
    const done = await doPass(req, body.act as PassAct, body)
    // Shown passes are cached pages, whatever case the name was asked in: made again when a stamp or a book comes or goes. Showing and hiding does it by itself (collections/Users.ts).
    if (body.act !== 'show' && body.act !== 'hide' && (req.user as User | null)?.passShown && (!done.had || done.books)) revalidatePath('/(frontend)/pass/[player]', 'page')
    return done
  })
}
