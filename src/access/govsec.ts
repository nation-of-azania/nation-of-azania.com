import type { FieldAccess } from 'payload'

import { hasRole, type Role } from './index'

/**
 * Who may read Azeegle GovSec: admins, and the members an admin has cleared
 * (Users → Azeegle GovSec), all of it or only certain nations. Never a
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
  analyst: 'Analyst: reads GovSec',
} as const

/** What an account may read: `nations` null for every nation, else only those named. */
export type Clearance = { nations: string[] | null }

type Account = { role?: Role | null; clearance?: string | null; clearedNations?: string[] | null } | null | undefined

export function clearanceOf(user: unknown): Clearance | null {
  const account = user as Account
  if (hasRole(account, 'admin')) return { nations: null }
  if (!hasRole(account, 'editor', 'resident') || account?.clearance !== 'analyst') return null
  const nations = (account.clearedNations ?? []).map((name) => name.trim()).filter(Boolean)
  return { nations: nations.length ? nations : null }
}

/** Field-level: who is cleared is for admins, and the account itself, to know. */
export const isOwnClearance: FieldAccess = ({ req, id }) =>
  hasRole(req.user, 'admin') || Boolean(req.user && id != null && String(req.user.id) === String(id))
