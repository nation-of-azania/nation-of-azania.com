'use server'

import config from '@payload-config'
import { headers as nextHeaders } from 'next/headers'
import { getPayload } from 'payload'

import { arrive, beginWalk, finishJoin, finishLink, finishReset, standOf, type FinishAnswer } from '@/lib/walk'
import type { WalkAnswer, WalkPurpose } from '@/maps/walk'

/** What the walk in the game asks of the server (src/lib/walk.ts); the page watches the live feed itself in between. */

const text = (value: unknown, most = 200): string => (typeof value === 'string' ? value.slice(0, most) : '')
const PURPOSES: WalkPurpose[] = ['join', 'link', 'reset']

const signedIn = async () => {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await nextHeaders() }).catch(() => ({ user: null }))
  return { payload, user }
}

export async function startWalk(asked: { purpose: WalkPurpose; player: string; code?: string }): Promise<WalkAnswer> {
  if (!PURPOSES.includes(asked?.purpose)) return { ok: false, message: 'Something went wrong. Reload the page.' }
  const { payload, user } = asked.purpose === 'link' ? await signedIn() : { payload: await getPayload({ config }), user: null }
  return beginWalk(payload, { purpose: asked.purpose, player: text(asked.player, 20), code: text(asked.code, 40), user: user?.id })
}

/** After a reload, or an answer lost on the way: which spot it is now. */
export async function walkNow(token: string): Promise<WalkAnswer> {
  return standOf(await getPayload({ config }), text(token, 40))
}

/** Asked once the page sees the player on the spot. Takes some three seconds: the server looks twice. */
export async function reachSpot(token: string): Promise<WalkAnswer> {
  return arrive(await getPayload({ config }), text(token, 40))
}

/** Afterwards the page signs them in itself, as the sign-in form does. */
export async function join(asked: { token: string; username: string; password: string; confirm: string }): Promise<FinishAnswer> {
  return finishJoin(await getPayload({ config }), {
    token: text(asked?.token, 40),
    username: text(asked?.username, 60),
    password: text(asked?.password, 500),
    confirm: text(asked?.confirm, 500),
  })
}

export async function linkPlayer(token: string): Promise<FinishAnswer> {
  const { payload, user } = await signedIn()
  if (!user) return { ok: false, message: 'Your session has ended. Sign in again to continue.' }
  return finishLink(payload, { token: text(token, 40), user: user.id })
}

export async function resetPassword(asked: { token: string; password: string; confirm: string }): Promise<FinishAnswer> {
  return finishReset(await getPayload({ config }), {
    token: text(asked?.token, 40),
    password: text(asked?.password, 500),
    confirm: text(asked?.confirm, 500),
  })
}
