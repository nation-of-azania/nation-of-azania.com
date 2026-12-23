import type { Payload } from 'payload'

import { MINECRAFT_NAME } from '../fields/minecraftName'

import { accountsOf, nameField } from './playerAccounts'

/**
 * Accounts by invitation (src/collections/Invites.ts). An admin who names
 * the player on an invitation vouches for them: whoever has the link makes
 * the account, and the name is on it from the start. One that names nobody
 * makes accounts without a player, which own nothing in the game until an
 * admin adds the name, or, while walks are on (src/maps/walk.ts), asks its
 * player to walk (src/lib/walk.ts).
 *
 * Whether someone counts as Azania's own isn't asked: a player's account is
 * a member's while the player lives in one of its towns, and not when they
 * don't (src/access/index.ts).
 */

export const MIN_PASSWORD_LENGTH = 10
export const USERNAME = /^[a-z0-9][a-z0-9_-]{2,29}$/i

export type OpenInvite = { id: number; /** The player an admin has named on it. */ player: string | null }
export type FinishAnswer = { ok: true; username: string } | { ok: false; message?: string; errors?: Record<string, string>; over?: boolean }
export type SignIn = { username: string; password: string; confirm: string }

/** The invitation this code opens, if it still does. */
export async function openInvite(payload: Payload, code: string): Promise<OpenInvite | null> {
  if (!/^[\w-]{8,40}$/.test(code)) return null
  const { docs } = await payload.find({ collection: 'invites', where: { code: { equals: code } }, limit: 1, depth: 0 })
  const invite = docs[0]
  if (!invite || invite.closed || Date.parse(invite.expiresAt) <= Date.now() || (invite.used ?? 0) >= invite.most) return null
  return { id: invite.id, player: invite.player || null }
}

export function passwordErrors(password: string, confirm: string): Record<string, string> {
  return {
    ...(password.length < MIN_PASSWORD_LENGTH ? { password: `Use at least ${MIN_PASSWORD_LENGTH} characters.` } : {}),
    ...(confirm !== password ? { confirm: 'The two passwords don’t match.' } : {}),
  }
}

/** What's wrong with how someone means to sign in, by field; nothing when it will do. */
export async function signInErrors(payload: Payload, { username, password, confirm }: SignIn, player: string): Promise<Record<string, string>> {
  const errors = passwordErrors(password, confirm)
  const plain = username.trim().toLowerCase()
  if (!USERNAME.test(plain)) errors.username = '3 to 30 letters, digits, dashes or underscores.'
  // Anyone can see a player's name, and five wrong passwords lock an account: the sign-in name is one only they know.
  else if (plain === player.toLowerCase().replace(/^\./, '')) errors.username = 'Choose something other than your player name: everyone can see that one.'
  else if ((await payload.count({ collection: 'users', where: { username: { equals: plain } } })).totalDocs) errors.username = 'That one is taken.'
  return errors
}

type Database = { drizzle: unknown; execute: (asked: { drizzle: unknown; raw: string }) => Promise<{ rows: unknown[] }> }
const run = ({ db }: Payload, raw: string) => {
  const database = db as unknown as Database
  return database.execute({ drizzle: database.drizzle, raw })
}

/**
 * Takes one of an invitation's places; false when there's none left. Counted
 * by the database in one step, as Payload would read the number and write it
 * in two, and two who ask in the same moment would both be let in.
 */
export async function takePlace(payload: Payload, invite: number): Promise<boolean> {
  const { rows } = await run(payload, `UPDATE invites SET used = COALESCE(used, 0) + 1 WHERE id = ${Math.trunc(invite)} AND COALESCE(used, 0) < most RETURNING id`)
  return rows.length === 1
}

/** Gives it back, when no account came of it. */
export async function giveBack(payload: Payload, invite: number): Promise<void> {
  await run(payload, `UPDATE invites SET used = used - 1 WHERE id = ${Math.trunc(invite)} AND used > 0`)
}

const CLOSED: FinishAnswer = { ok: false, message: 'This invitation has been used or has run out. Ask whoever sent it for a new one.' }

/** A new account from an invitation: for the player it names, else for whoever they say they are, whose name an admin then adds. */
export async function acceptInvite(payload: Payload, { code, name, ...signIn }: SignIn & { code: string; name?: string }): Promise<FinishAnswer> {
  const invite = await openInvite(payload, code)
  if (!invite) return CLOSED
  const says = invite.player ?? (name ?? '').trim()
  const errors = await signInErrors(payload, signIn, says)
  if (!MINECRAFT_NAME.test(says)) errors.name = 'Your name in the game: 3 to 16 letters, digits or underscores, with a dot in front if you play on Bedrock.'
  if (Object.keys(errors).length) return { ok: false, errors }
  if (invite.player && (await accountsOf(payload, invite.player)).length) {
    return { ok: false, message: `${invite.player} already has an account. If it’s yours and you’ve lost the password, ask an administrator for a new one.` }
  }
  if (!(await takePlace(payload, invite.id))) return CLOSED
  const username = signIn.username.trim().toLowerCase()
  try {
    await payload.create({
      collection: 'users',
      data: {
        username,
        password: signIn.password,
        name: says.replace(/^\./, ''),
        role: 'player',
        ...(invite.player ? nameField(invite.player) : {}),
        invite: invite.id,
      },
      depth: 0,
    })
  } catch (error) {
    await giveBack(payload, invite.id)
    throw error
  }
  return { ok: true, username }
}
