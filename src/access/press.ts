import { APIError, type PayloadRequest, type Where } from 'payload'

import { isForeignDesign } from '../contexts/designs'
import type { ContextTree } from '../contexts/tree'
import { playerNames } from '../maps/cartography'
import { playerKey, type Roster } from '../lists/resolve'
import { isOpen, LIMITS } from '../press/licence'
import type { PressLicence, User } from '../payload-types'
import { hasRole } from './index'
import { contextIdsWith, getScope, type Scope } from './scope'

/**
 * Foreign press on the server: which branch of Azeegle News something is in,
 * under what licence, whose articles are with the Government, and whether anyone
 * behind a firm is on a sanction list. The collections' hooks ask here
 * (PressLicences, PressSubmissions, Articles, Media, Profiles, DraftLinks).
 */

export const idOf = (value: unknown): number | undefined =>
  typeof value === 'number' ? value : (value as { id?: number } | null | undefined)?.id

/** A refusal whose words the person asking is meant to read. */
export const refusal = (message: string, status = 403): APIError => new APIError(message, status, null, true)

/** The nation's branch that `id` is, or lies in: right below Azeegle News. */
export function branchOf(tree: ContextTree, id: number | null | undefined): number | null {
  if (id == null || !isForeignDesign(tree.designOf(id))) return null
  return tree.ancestors(id)[1]?.id ?? null
}

export const isForeign = (scope: Scope, contextId: number | null | undefined): boolean =>
  contextId != null && isForeignDesign(scope.tree.designOf(contextId))

/**
 * The licence an account writes under in a nation's branch, which several
 * firms may share: the one it writes under already (`current`), while it's
 * still one of the firm's people; else one in force, else the latest.
 */
export async function licenceFor(req: PayloadRequest, branch: number, account: number, current?: number): Promise<PressLicence | null> {
  const { docs } = await req.payload.find({
    collection: 'press-licences',
    where: { and: [{ context: { equals: branch } }, { or: [{ holder: { equals: account } }, { writers: { in: [account] } }] }] },
    sort: '-updatedAt',
    pagination: false,
    limit: 0,
    depth: 0,
    req,
  })
  return docs.find(({ id }) => id === current) ?? docs.find(({ state }) => state === 'granted') ?? docs[0] ?? null
}

/** The accounts that write for a firm: its holder, and those staff added. */
export const peopleOf = (licence: Pick<PressLicence, 'holder' | 'writers'>): number[] => [
  ...new Set([licence.holder, ...(licence.writers ?? [])].map(idOf).filter((id): id is number => id != null)),
]

/** Whether the asker writes for a foreign firm and publishes nowhere: then what they upload is held until an article with it is passed. */
export async function writesFromAbroad(req: PayloadRequest): Promise<boolean> {
  if (!req.user || hasRole(req.user, 'editor', 'admin')) return false
  const scope = await getScope(req)
  return contextIdsWith(scope, 'write').some((id) => isForeign(scope, id)) && contextIdsWith(scope, 'publish').length === 0
}

/** The articles of the asker's that are with the Government, and so not theirs to change until they're read or taken back. */
export async function handedIn(req: PayloadRequest, where: Where = {}): Promise<number[]> {
  if (!req.user) return []
  const { docs } = await req.payload.find({
    collection: 'press-submissions',
    where: { and: [{ state: { equals: 'submitted' } }, { submittedBy: { equals: req.user.id } }, where] },
    pagination: false,
    limit: 0,
    depth: 0,
    select: { article: true },
    req,
  })
  return docs.map((doc) => idOf(doc.article)).filter((id): id is number => id != null)
}

/** How many of something an account made since a moment ago. */
export async function madeSince(req: PayloadRequest, collection: 'articles' | 'media' | 'news-links' | 'press-licences', by: string, ms: number): Promise<number> {
  const { totalDocs } = await req.payload.count({
    collection,
    where: { and: [{ [by]: { equals: req.user?.id ?? -1 } }, { createdAt: { greater_than: new Date(Date.now() - ms).toISOString() } }] },
    req,
  })
  return totalDocs
}

export const DAY_MS = 86_400_000
export { isOpen, LIMITS }

export type SanctionHit = { list: string; listId: number; name: string; through: string | null }

const same = (a: string, b: string) => a.trim().replace(/[\s_]+/g, ' ').toLowerCase() === b.trim().replace(/[\s_]+/g, ' ').toLowerCase()

/**
 * Where these accounts' players stand on Azania's sanction lists, public or
 * not, as last recorded; and whether the nation a firm says it is from is
 * on one itself. For staff alone: the lists may be theirs only.
 */
export async function sanctionsOn(req: PayloadRequest, accounts: number[], home?: string | null): Promise<SanctionHit[]> {
  const [{ docs: lists }, { docs: users }] = await Promise.all([
    req.payload.find({ collection: 'lists', where: { kind: { equals: 'sanctions' } }, pagination: false, limit: 0, depth: 0, req }),
    accounts.length
      ? req.payload.find({ collection: 'users', where: { id: { in: accounts } }, pagination: false, limit: 0, depth: 0, req })
      : { docs: [] as User[] },
  ])
  const names = users.flatMap((user) => playerNames(user))
  return lists.flatMap((list): SanctionHit[] => {
    const roster = (list.roster && typeof list.roster === 'object' && !Array.isArray(list.roster) ? list.roster : {}) as Roster
    const rows = list.entries ?? []
    const at = { list: list.name, listId: list.id }
    const players = names.flatMap((name): SanctionHit[] => {
      const member = roster[playerKey(name)]
      if (member) return [{ ...at, name, through: member.via?.find((via) => via.kind !== 'player')?.name ?? null }]
      // Named outright, and not yet on the roster.
      return rows.some((row) => row.kind === 'player' && same(row.name, name)) ? [{ ...at, name, through: null }] : []
    })
    const nation = home && rows.some((row) => row.kind !== 'player' && same(row.name, home)) ? [{ ...at, name: home, through: null }] : []
    return [...players, ...nation]
  })
}
