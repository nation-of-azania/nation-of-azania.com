'use server'

import config from '@payload-config'
import { headers as nextHeaders } from 'next/headers'
import { getPayload } from 'payload'

import { acceptInvite, type FinishAnswer } from '@/lib/invites'
import { arrive, beginWalk, finishJoin, finishLink, finishReset, standOf } from '@/lib/walk'
import { WALKS_OFF, WALKS_ON, type WalkAnswer, type WalkPurpose } from '@/maps/walk'

/**
 * An invitation accepted (src/lib/invites.ts), and what the walk in the game
 * asks of the server (src/lib/walk.ts); the page watches the live feed itself
 * in between. While walks are off, all that has to do with them is refused
 * here, whatever page it comes from.
 */

const text = (value: unknown, most = 200): string => (typeof value === 'string' ? value.slice(0, most) : '')
const OFF = { ok: false as const, message: WALKS_OFF, over: true }
const PURPOSES: WalkPurpose[] = ['join', 'link', 'reset']

const signedIn = async () => {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await nextHeaders() }).catch(() => ({ user: null }))
  return { payload, user }
}

export async function startWalk(asked: { purpose: WalkPurpose; player: string; code?: string }): Promise<WalkAnswer> {
  if (!WALKS_ON) return OFF
  if (!PURPOSES.includes(asked?.purpose)) return { ok: false, message: 'Something went wrong. Reload the page.' }
  const { payload, user } = asked.purpose === 'link' ? await signedIn() : { payload: await getPayload({ config }), user: null }
  return beginWalk(payload, { purpose: asked.purpose, player: text(asked.player, 20), code: text(asked.code, 40), user: user?.id })
}

/** After a reload, or an answer lost on the way: which spot it is now. */
export async function walkNow(token: string): Promise<WalkAnswer> {
  if (!WALKS_ON) return OFF
  return standOf(await getPayload({ config }), text(token, 40))
}

/** Asked once the page sees the player on the spot. Takes some three seconds: the server looks twice. */
export async function reachSpot(token: string): Promise<WalkAnswer> {
  if (!WALKS_ON) return OFF
  return arrive(await getPayload({ config }), text(token, 40))
}

/** Afterwards the page signs them in itself, as the sign-in form does. `name` counts only for an invitation that names nobody. */
export async function accept(asked: { code: string; name?: string; username: string; password: string; confirm: string }): Promise<FinishAnswer> {
  return acceptInvite(await getPayload({ config }), {
    code: text(asked?.code, 40),
    name: text(asked?.name, 20),
    username: text(asked?.username, 60),
    password: text(asked?.password, 500),
    confirm: text(asked?.confirm, 500),
  })
}

/** The same, for whoever has walked. */
export async function join(asked: { token: string; username: string; password: string; confirm: string }): Promise<FinishAnswer> {
  if (!WALKS_ON) return OFF
  return finishJoin(await getPayload({ config }), {
    token: text(asked?.token, 40),
    username: text(asked?.username, 60),
    password: text(asked?.password, 500),
    confirm: text(asked?.confirm, 500),
  })
}

export async function linkPlayer(token: string): Promise<FinishAnswer> {
  if (!WALKS_ON) return OFF
  const { payload, user } = await signedIn()
  if (!user) return { ok: false, message: 'Your session has ended. Sign in again to continue.' }
  return finishLink(payload, { token: text(token, 40), user: user.id })
}

export async function resetPassword(asked: { token: string; password: string; confirm: string }): Promise<FinishAnswer> {
  if (!WALKS_ON) return OFF
  return finishReset(await getPayload({ config }), {
    token: text(asked?.token, 40),
    password: text(asked?.password, 500),
    confirm: text(asked?.confirm, 500),
  })
}
