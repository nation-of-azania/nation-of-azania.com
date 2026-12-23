import { randomInt } from 'node:crypto'

import type { Payload } from 'payload'

import { MINECRAFT_NAME } from '../fields/minecraftName'
import type { User } from '../payload-types'

import { accountsOf, nameField } from './playerAccounts'

/**
 * Who someone says they are, until an admin confirms it. An account made
 * with an open invitation (src/lib/invites.ts) has no player: it keeps the
 * name its owner gave (`claim`) and a short code to post in public
 * (`claimCode`), in the game or on Discord. An admin sees there who posted
 * it, and confirms it at /confirm: then the name is on the account.
 *
 * The code opens nothing, so anyone may see it; the sign-in name stays
 * private, since five wrong passwords lock an account. A code stands for one
 * account saying one name: another name gets another code, so what an admin
 * read is what they confirm.
 */

/** Without vowels, so it spells nothing, and without what looks alike. */
const LETTERS = '23456789BCDFGHJKMNPQRSTVWXZ'
const LENGTH = 5
export const newClaimCode = () => Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('')

export const BAD_NAME = 'Your name in the game: 3 to 16 letters, digits or underscores, with a dot in front if you play on Bedrock.'
export const hasAccount = (player: string) =>
  `${player} already has an account. If it’s yours and you’ve lost the password, ask an administrator for a new one.`

export type Claim = { player: string; code: string }
export type Claimant = Claim & {
  id: number
  /** What they sign in with, for the admin to know the account by. */
  username: string
  /** When the account was made. */
  since: string
  /** The name is on another account already, so this can't be confirmed. */
  taken: boolean
  /** Others wait who say they're the same player. */
  rivals: number
}
export type ClaimAnswer = { ok: true; player: string } | { ok: false; message: string }

/** What an account says and waits to have confirmed; null once it has a player, or says nothing. */
export const claimOf = (user: Pick<User, 'claim' | 'claimCode' | 'minecraftName' | 'bedrockName'>): Claim | null =>
  user.claim && user.claimCode && !user.minecraftName && !user.bedrockName ? { player: user.claim, code: user.claimCode } : null

/** Someone signed in says which player they are; for accounts without one. Said again, with another name, the code before is void. */
export async function sayWho(payload: Payload, user: User, name: string): Promise<ClaimAnswer> {
  const player = name.trim()
  if (user.minecraftName || user.bedrockName) return { ok: false, message: 'There’s a player on your account already. An admin can change it.' }
  if (!MINECRAFT_NAME.test(player)) return { ok: false, message: BAD_NAME }
  if ((await accountsOf(payload, player)).length) return { ok: false, message: hasAccount(player) }
  if (claimOf(user)?.player === player) return { ok: true, player }
  await payload.update({ collection: 'users', id: user.id, data: { claim: player, claimCode: newClaimCode() }, depth: 0 })
  return { ok: true, player }
}

/** Everyone who waits, whoever has waited longest first. For admins alone: the callers ask. */
export async function claimants(payload: Payload): Promise<Claimant[]> {
  const { docs } = await payload.find({
    collection: 'users',
    where: { claimCode: { exists: true } },
    sort: 'createdAt',
    limit: 500,
    pagination: false,
    depth: 0,
  })
  const waiting = docs.flatMap((user) => {
    const claim = claimOf(user)
    return claim ? [{ ...claim, id: user.id, username: user.username, since: user.createdAt }] : []
  })
  if (!waiting.length) return []
  const { docs: named } = await payload.find({
    collection: 'users',
    where: { or: [{ minecraftName: { exists: true } }, { bedrockName: { exists: true } }] },
    select: { minecraftName: true, bedrockName: true },
    limit: 0,
    pagination: false,
    depth: 0,
  })
  const taken = new Set(named.flatMap((user) => [user.minecraftName, user.bedrockName]).flatMap((name) => (name ? [name.toLowerCase()] : [])))
  const same = (player: string) => waiting.filter((other) => other.player.toLowerCase() === player.toLowerCase()).length - 1
  return waiting.map((one) => ({ ...one, taken: taken.has(one.player.toLowerCase()), rivals: same(one.player) }))
}

/**
 * Whom a message belongs to among those who wait: it holds their code, in
 * any case, with a link or words around it, or is nothing but the name they
 * sign in with, posted in its place.
 */
export function findClaimant(waiting: Claimant[], message: string): Claimant | null {
  const words = message.toUpperCase().split(/[^A-Z0-9_-]+/).filter(Boolean)
  return (
    waiting.find((one) => words.includes(one.code)) ??
    (words.length === 1 ? waiting.find((one) => one.username.toUpperCase() === words[0]) : undefined) ??
    null
  )
}

const byCode = async (payload: Payload, code: string) => {
  const { docs } = await payload.find({ collection: 'users', where: { claimCode: { equals: code } }, limit: 1, depth: 0 })
  const claim = docs[0] ? claimOf(docs[0]) : null
  return claim ? { ...claim, user: docs[0] } : null
}
const GONE: ClaimAnswer = { ok: false, message: 'Nobody waits with this code any more. They may have been confirmed already, or have given another name.' }

/** An admin has seen that player post this code: the name goes on the account. */
export async function confirmClaim(payload: Payload, code: string): Promise<ClaimAnswer> {
  const claim = await byCode(payload, code)
  if (!claim) return GONE
  if ((await accountsOf(payload, claim.player)).length) return { ok: false, message: `${claim.player} is on another account already. Look under Users.` }
  await payload.update({ collection: 'users', id: claim.user.id, data: nameField(claim.player), depth: 0 })
  return { ok: true, player: claim.player }
}

/** It wasn't them: the account stays, without a player, and may say another name. */
export async function refuseClaim(payload: Payload, code: string): Promise<ClaimAnswer> {
  const claim = await byCode(payload, code)
  if (!claim) return GONE
  await payload.update({ collection: 'users', id: claim.user.id, data: { claim: null, claimCode: null }, depth: 0 })
  return { ok: true, player: claim.player }
}
