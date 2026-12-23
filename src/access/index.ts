import type { Access, FieldAccess, PayloadRequest } from 'payload'

import { anyLivesAmong, playerNames, type CartographyAccount } from '../maps/cartography'

/**
 * Access levels (src/collections/Users.ts → role). A guest is a writer from
 * outside Azania: like a resident, the contexts granted are all they reach,
 * and, not being a member, they never see what members see (lists shown to
 * members, src/access/lists.ts). A player joined by invitation, from any
 * nation, with a player's name an admin vouched for (src/lib/invites.ts) or
 * they proved in the game (src/lib/walk.ts): they are a member while that
 * player lives in one of Azania's towns, and not when they don't.
 */
export type Role = 'guest' | 'player' | 'resident' | 'editor' | 'admin'

const MEMBER_KEY = 'azaniaMember'

/** Whether the asker is one of Azania's own. Only a player's account needs looking up, once per request. */
export async function isMemberFor(req: PayloadRequest): Promise<boolean> {
  const user = req.user as (CartographyAccount & { role?: Role | null }) | null
  if (!user?.role || user.role === 'guest') return false
  if (user.role !== 'player') return true
  const names = playerNames(user)
  if (names.length === 0) return false
  const cached = req.context[MEMBER_KEY] as Promise<boolean> | undefined
  if (cached) return cached
  const promise = livesInAzania(req, names)
  req.context[MEMBER_KEY] = promise
  return promise
}

/** Whether a player by any of these names lives in one of Azania's towns. */
export async function livesInAzania(req: PayloadRequest, names: string[]): Promise<boolean> {
  if (names.length === 0) return false
  return req.payload
    .find({
      collection: 'towns',
      where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }, { kind: { equals: 'town' } }] },
      limit: 0,
      depth: 0,
      pagination: false,
      select: { residents: true },
      req,
    })
    .then(({ docs }) =>
      docs.some((town) => Array.isArray(town.residents) && anyLivesAmong(names, town.residents.filter((name): name is string => typeof name === 'string'))),
    )
}

type MaybeUser = null | undefined | { role?: Role | null }

export const hasRole = (user: MaybeUser, ...roles: Role[]): boolean =>
  Boolean(user?.role && roles.includes(user.role))

/** Admins only. */
export const isAdmin: Access = ({ req }) => hasRole(req.user, 'admin')

/** Editors and admins. */
export const isEditorOrAdmin: Access = ({ req }) => hasRole(req.user, 'editor', 'admin')

/** Field-level: admins only. */
export const isAdminField: FieldAccess = ({ req }) => hasRole(req.user, 'admin')

/** Field-level: editors and admins. */
export const isEditorOrAdminField: FieldAccess = ({ req }) => hasRole(req.user, 'editor', 'admin')
