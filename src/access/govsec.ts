import type { FieldAccess } from 'payload'

import { hasRole, type Role } from './index'

/**
 * Who may read Azeegle GovSec: admins, and the members an admin has cleared
 * (Users → Azeegle GovSec): an analyst for the nations abroad, all or only
 * certain ones; a director for Azania's own residents besides. Never a
 * guest, whatever their account says. The code is public and so is the
 * fact that GovSec exists; what it knows is not, so every page and route of
 * its goes by `clearanceOf`, on the server, from the account as the
 * database has it now. Its collections answer nobody over Payload's API
 * (src/collections/GovSecDays.ts, src/globals/GovSec.ts). The map in the
 * browser asks here whether to offer it, so nothing of the server's may be
 * imported.
 */
export const CLEARANCES = {
  none: 'None',
  analyst: 'Analyst: players, towns and nations abroad',
  director: 'Director: Azania’s own residents and towns, too',
} as const

/** What an account may read: `nations` null for every nation abroad, else only those named; `home` for Azania's own, which no list of nations gives. */
export type Clearance = { nations: string[] | null; home: boolean }

type Account = { role?: Role | null; clearance?: string | null; clearedNations?: string[] | null } | null | undefined

export function clearanceOf(user: unknown): Clearance | null {
  const account = user as Account
  if (hasRole(account, 'admin')) return { nations: null, home: true }
  if (!hasRole(account, 'editor', 'resident') || (account?.clearance !== 'analyst' && account?.clearance !== 'director')) return null
  const nations = (account.clearedNations ?? []).map((name) => name.trim()).filter(Boolean)
  return { nations: nations.length ? nations : null, home: account.clearance === 'director' }
}

/** Field-level: who is cleared is for admins, and the account itself, to know. */
export const isOwnClearance: FieldAccess = ({ req, id }) =>
  hasRole(req.user, 'admin') || Boolean(req.user && id != null && String(req.user.id) === String(id))
