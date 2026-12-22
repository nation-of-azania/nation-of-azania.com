import { randomBytes, randomInt } from 'node:crypto'

import type { Payload, Where } from 'payload'

import { MINECRAFT_NAME } from '../fields/minecraftName'
import { WORLD_LIMIT, type Point } from '../maps/geo'
import { isBedrockName, type LivePlayers } from '../maps/players'
import { onSpot, PROOF_MS, WALK_LEAST, WALK_MOST, WALK_MS, type Walk, type WalkAnswer, type WalkPurpose } from '../maps/walk'
import type { User } from '../payload-types'

import { feed } from './livePlayers'

/**
 * Proving which player someone is, without anyone vouching for them: they
 * say who they are while they're on the server, the site picks a spot near
 * where they stand and then a second one, and only whoever plays that
 * player can walk there. The browser watches the live feed itself, free of
 * charge, and asks here only when the player seems to be on the spot; here
 * the feed is read again, twice, a moment apart.
 *
 * Three things rest on it: a new account, by invitation ('join'); a name
 * added to an account, or changed ('link'); and a forgotten password
 * ('reset'), which is why a walk is hard to come by for someone else's
 * player: spots are told one at a time, a player's walks are counted, and
 * the accounts that could do harm (staff, diplomats, GovSec's) aren't
 * opened this way at all.
 *
 * What it can't tell: a Java name given up and taken by someone else. The
 * feed carries names only.
 */

/** Walks begun for one player in a day; fewer for a password, as someone else may be asking. */
const A_DAY: Record<WalkPurpose, number> = { join: 8, link: 8, reset: 6 }
/** Walks begun in a day by everyone together, past which something is wrong. */
const A_DAY_ALL = 400
const DAY_MS = 86_400_000
export const MIN_PASSWORD_LENGTH = 10
export const USERNAME = /^[a-z0-9][a-z0-9_-]{2,29}$/i

export type Tools = { read: () => Promise<LivePlayers>; wait: (ms: number) => Promise<void> }
let reader: (() => Promise<LivePlayers>) | null = null
const LIVE: Tools = {
  read: () => (reader ??= feed())(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}
/** Between the two readings that must both find the player on the spot; the server moves its heads about every two seconds. */
const TWICE_MS = 2500

const no = (message: string, over = false): WalkAnswer => ({ ok: false, message, ...(over ? { over } : {}) })
const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : typeof (value as { id?: unknown } | null)?.id === 'number' ? (value as { id: number }).id : null

/** A spot a short walk from here, in any direction. */
function spotFrom([x, z]: Point): Point {
  const angle = (randomInt(3600) / 3600) * 2 * Math.PI
  const far = randomInt(WALK_LEAST, WALK_MOST + 1)
  const within = (value: number) => Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, Math.round(value)))
  return [within(x + Math.cos(angle) * far), within(z + Math.sin(angle) * far)]
}

/** The accounts a player's name is on, in any case. */
export async function accountsOf(payload: Payload, player: string): Promise<User[]> {
  const field = isBedrockName(player) ? 'bedrockName' : 'minecraftName'
  const { docs } = await payload.find({
    collection: 'users',
    // `like` finds it in any case, and in longer names too: those are left out below.
    where: { [field]: { like: player } },
    limit: 0,
    pagination: false,
    depth: 0,
  })
  return docs.filter((user) => user[field]?.trim().toLowerCase() === player.toLowerCase())
}

/** The invitation this code opens, if it still does. */
export async function openInvite(payload: Payload, code: string): Promise<{ id: number } | null> {
  if (!/^[\w-]{8,40}$/.test(code)) return null
  const { docs } = await payload.find({ collection: 'invites', where: { code: { equals: code } }, limit: 1, depth: 0 })
  const invite = docs[0]
  if (!invite || invite.closed || Date.parse(invite.expiresAt) <= Date.now() || (invite.used ?? 0) >= invite.most) return null
  return { id: invite.id }
}

function walkOf(row: { token: string; player: string; purpose: WalkPurpose; spots: unknown; reached: number; expiresAt: string }): Walk {
  // Payload's update keeps an array within an array as { 0: x, 1: z }: made a pair again for the browser.
  const spot = (row.spots as Point[])[row.reached]
  return {
    token: row.token,
    player: row.player,
    purpose: row.purpose,
    spot: spot ? [spot[0], spot[1]] : null,
    reached: row.reached,
    until: Date.parse(row.expiresAt),
  }
}

const NOT_SEEN = (player: string) =>
  `The map can’t see ${player} right now. Be online in the main world (not the Nether or the End), not invisible or hidden from the map, and try again.`

export async function beginWalk(
  payload: Payload,
  { purpose, player, code, user }: { purpose: WalkPurpose; player: string; code?: string; user?: number },
  tools: Tools = LIVE,
): Promise<WalkAnswer> {
  if (!MINECRAFT_NAME.test(player)) return no('Choose your player from the list.')
  const invite = purpose === 'join' ? await openInvite(payload, code ?? '') : null
  if (purpose === 'join' && !invite) return no('This invitation has been used or has run out. Ask whoever sent it for a new one.')
  if (purpose === 'link' && !user) return no('Sign in first.')

  const key = player.toLowerCase()
  const lately: Where = { createdAt: { greater_than: new Date(Date.now() - DAY_MS).toISOString() } }
  const [mine, all] = await Promise.all([
    payload.count({ collection: 'walks', where: { and: [lately, { key: { equals: key } }, { purpose: { equals: purpose } }] } }),
    payload.count({ collection: 'walks', where: lately }),
  ])
  if (mine.totalDocs >= A_DAY[purpose] || all.totalDocs >= A_DAY_ALL) return no('That’s enough walks for one day. Try again tomorrow, or ask an administrator.')

  const reading = await tools.read()
  if (reading.offline) return no('The Rulercraft map isn’t answering. Try again in a minute.')
  const seen = reading.players.find(({ name }) => name.toLowerCase() === key)
  if (!seen) return no(NOT_SEEN(player))

  await payload.delete({ collection: 'walks', where: { expiresAt: { less_than: new Date(Date.now() - 2 * DAY_MS).toISOString() } } })
  const first = spotFrom([seen.x, seen.z])
  const row = await payload.create({
    collection: 'walks',
    data: {
      token: randomBytes(18).toString('base64url'),
      purpose,
      key,
      player: seen.name,
      invite: invite?.id,
      user,
      spots: [first, spotFrom(first)],
      reached: 0,
      expiresAt: new Date(Date.now() + WALK_MS).toISOString(),
    },
    depth: 0,
  })
  return { ok: true, walk: walkOf(row) }
}

const rowOf = async (payload: Payload, token: string) =>
  /^[\w-]{20,40}$/.test(token) ? ((await payload.find({ collection: 'walks', where: { token: { equals: token } }, limit: 1, depth: 0 })).docs[0] ?? null) : null

/** How a walk stands: for a page that was reloaded, or never heard the answer to its last question. */
export async function standOf(payload: Payload, token: string): Promise<WalkAnswer> {
  const row = await rowOf(payload, token)
  if (!row || Date.parse(row.expiresAt) <= Date.now()) return no('Time’s up for this walk. Start a new one.', true)
  return { ok: true, walk: walkOf(row) }
}

/** The browser says the player is on the spot: looks for itself, twice. */
export async function arrive(payload: Payload, token: string, tools: Tools = LIVE): Promise<WalkAnswer> {
  const row = await rowOf(payload, token)
  if (!row || Date.parse(row.expiresAt) <= Date.now()) return no('Time’s up for this walk. Start a new one.', true)
  const spot = (row.spots as Point[])[row.reached]
  if (!spot) return { ok: true, walk: walkOf(row) }
  const there = async () => {
    const reading = await tools.read()
    const seen = reading.players.find(({ name }) => name === row.player)
    return seen && !reading.offline && onSpot(seen, spot) ? reading.at : null
  }
  const once = await there()
  if (once === null) return no('Not quite there yet. Stand on the spot and stay a moment.')
  await tools.wait(TWICE_MS)
  const twice = await there()
  if (twice === null || twice <= once) return no('Nearly! Stand still on the spot for a few seconds.')
  const reached = row.reached + 1
  const done = reached >= (row.spots as Point[]).length
  const saved = await payload.update({
    collection: 'walks',
    id: row.id,
    data: { reached, ...(done ? { expiresAt: new Date(Date.now() + PROOF_MS).toISOString() } : {}) },
    depth: 0,
  })
  return { ok: true, walk: walkOf(saved) }
}

type Proof = { id: number; player: string; invite: number | null; user: number | null }

/** A finished walk of this kind, still good. */
async function proofOf(payload: Payload, token: string, purpose: WalkPurpose): Promise<Proof | null> {
  const row = await rowOf(payload, token)
  if (!row || row.purpose !== purpose || row.reached < (row.spots as Point[]).length || Date.parse(row.expiresAt) <= Date.now()) return null
  return { id: row.id, player: row.player, invite: idOf(row.invite), user: idOf(row.user) }
}

/** A proof is good once. False when another request spent it first. */
async function spend(payload: Payload, proof: Proof): Promise<boolean> {
  const { docs } = await payload.delete({ collection: 'walks', where: { id: { equals: proof.id } }, depth: 0 })
  return docs.length === 1
}

export type FinishAnswer = { ok: true; username: string } | { ok: false; message?: string; errors?: Record<string, string>; over?: boolean }

const WALK_OVER: FinishAnswer = { ok: false, message: 'The walk has run out. Start again and it’ll be quick.', over: true }

export function passwordErrors(password: string, confirm: string): Record<string, string> {
  return {
    ...(password.length < MIN_PASSWORD_LENGTH ? { password: `Use at least ${MIN_PASSWORD_LENGTH} characters.` } : {}),
    ...(confirm !== password ? { confirm: 'The two passwords don’t match.' } : {}),
  }
}

const nameField = (player: string) => (isBedrockName(player) ? { bedrockName: player } : { minecraftName: player })

/** A new account for the player who walked. */
export async function finishJoin(
  payload: Payload,
  { token, username, password, confirm }: { token: string; username: string; password: string; confirm: string },
): Promise<FinishAnswer> {
  const proof = await proofOf(payload, token, 'join')
  if (!proof || proof.invite === null) return WALK_OVER
  const errors = passwordErrors(password, confirm)
  const plain = username.trim().toLowerCase()
  if (!USERNAME.test(plain)) errors.username = '3 to 30 letters, digits, dashes or underscores.'
  // Anyone can see a player's name, and five wrong passwords lock an account: the sign-in name is one only they know.
  else if (plain === proof.player.toLowerCase().replace(/^\./, '')) errors.username = 'Choose something other than your player name: everyone can see that one.'
  else if ((await payload.count({ collection: 'users', where: { username: { equals: plain } } })).totalDocs) errors.username = 'That one is taken.'
  if (Object.keys(errors).length) return { ok: false, errors }
  if ((await accountsOf(payload, proof.player)).length) {
    return { ok: false, message: `${proof.player} already has an account. If it’s yours and you’ve lost the password, reset it from the sign-in page.` }
  }
  const invite = await payload.findByID({ collection: 'invites', id: proof.invite, depth: 0, disableErrors: true })
  if (!invite || invite.closed || (invite.used ?? 0) >= invite.most) return { ok: false, message: 'This invitation has just been used up. Ask for a new one.' }
  if (!(await spend(payload, proof))) return WALK_OVER
  await payload.update({ collection: 'invites', id: invite.id, data: { used: (invite.used ?? 0) + 1 }, depth: 0 })
  await payload.create({
    collection: 'users',
    data: {
      username: plain,
      password,
      name: proof.player.replace(/^\./, ''),
      role: 'player',
      ...nameField(proof.player),
      invite: invite.id,
      walkedAt: new Date().toISOString(),
    },
    depth: 0,
  })
  return { ok: true, username: plain }
}

/** Puts the player who walked on the signed-in account, in place of the name of that kind it had. */
export async function finishLink(payload: Payload, { token, user }: { token: string; user: number }): Promise<FinishAnswer> {
  const proof = await proofOf(payload, token, 'link')
  if (!proof || proof.user !== user) return WALK_OVER
  if ((await accountsOf(payload, proof.player)).some(({ id }) => id !== user)) {
    return { ok: false, message: `${proof.player} is on another account. If that’s yours too, ask an administrator to join them.` }
  }
  if (!(await spend(payload, proof))) return WALK_OVER
  const saved = await payload.update({
    collection: 'users',
    id: user,
    data: { ...nameField(proof.player), walkedAt: new Date().toISOString() },
    depth: 0,
  })
  return { ok: true, username: saved.username ?? '' }
}

/** Accounts an administrator must open: what they can do is worth more than a walk proves. */
export const walkOpens = (user: Pick<User, 'role' | 'diplomat' | 'clearance' | 'contextAccess'>): boolean =>
  user.role !== 'admin' &&
  user.role !== 'editor' &&
  !user.diplomat &&
  (!user.clearance || user.clearance === 'none') &&
  !(user.contextAccess ?? []).some(({ level }) => level && level !== 'write')

/** A new password for the player who walked; every device is signed out, and a lock after wrong passwords lifted. */
export async function finishReset(payload: Payload, { token, password, confirm }: { token: string; password: string; confirm: string }): Promise<FinishAnswer> {
  const proof = await proofOf(payload, token, 'reset')
  if (!proof) return WALK_OVER
  const errors = passwordErrors(password, confirm)
  if (Object.keys(errors).length) return { ok: false, errors }
  const accounts = await accountsOf(payload, proof.player)
  if (accounts.length === 0) return { ok: false, message: `There’s no account for ${proof.player}.` }
  const [account] = accounts
  if (accounts.length > 1 || !walkOpens(account)) return { ok: false, message: 'This account’s password is reset by an administrator. Ask one.' }
  if (!(await spend(payload, proof))) return WALK_OVER
  await payload.update({
    collection: 'users',
    id: account.id,
    data: { password, walkedAt: new Date().toISOString(), sessions: [], loginAttempts: 0, lockUntil: null },
    depth: 0,
  })
  return { ok: true, username: account.username ?? '' }
}
