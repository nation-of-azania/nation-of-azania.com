import type { CollectionBeforeOperationHook, PayloadRequest, Where } from 'payload'

import { DESIGNS, isUnsignedDesign } from '../contexts/designs'
import { hasRole } from './index'
import { contextIdsWith, getScope } from './scope'

/**
 * Who wrote an unsigned article is hidden where it's read (Articles →
 * canSeeAuthor, Profiles → canSeeOwner), but a hidden field can still be
 * asked about: `?where[author][equals]=7` lists what account 7 wrote,
 * without the answer naming it, and `?sort=author` puts one writer's
 * articles side by side. Payload decides a filter by the field in general,
 * never by the article, so these hooks see to it: a question that leans on
 * the author (or a profile's owner) is only ever answered from what the
 * asker may see the author of. Staff, and the server's own reads, ask freely.
 */

const UNSIGNED = Object.keys(DESIGNS).filter(isUnsignedDesign)

/** `author`, `author.username`, `byline.owner`, `author__name`…; a version's own paths are readVersions' business. */
const asksWho = (path: string): boolean => {
  const steps = path.replace(/^-/, '').replace(/__/g, '.').split('.')
  return steps[0] !== 'version' && steps.some((step) => step === 'author' || step === 'owner')
}

/** Whether a filter names the writer anywhere in it. */
export function filtersByWriter(where: unknown): boolean {
  if (Array.isArray(where)) return where.some(filtersByWriter)
  if (!where || typeof where !== 'object') return false
  return Object.entries(where).some(([key, value]) =>
    /^(and|or)$/i.test(key) ? filtersByWriter(value) : asksWho(key),
  )
}

type Question = { where?: Where; sort?: unknown; field?: unknown }

export const leansOnWriter = ({ where, sort, field }: Question): boolean =>
  filtersByWriter(where) ||
  (typeof field === 'string' && asksWho(field)) ||
  (Array.isArray(sort) ? sort : typeof sort === 'string' ? sort.split(',') : []).some(
    (path) => typeof path === 'string' && asksWho(path.trim()),
  )

const answeredFrom =
  (visible: (req: PayloadRequest) => Promise<Where>): CollectionBeforeOperationHook =>
  async ({ args, overrideAccess, req }) => {
    if (overrideAccess || !args || hasRole(req.user, 'editor', 'admin')) return args
    const question = args as Question
    if (!leansOnWriter(question)) return args
    const seen = await visible(req)
    return { ...args, where: question.where ? { and: [question.where, seen] } : seen }
  }

/** Articles whose author the asker may see: any in a signed paper, their own, and those where they publish. */
export const askOfSignedArticles = answeredFrom(async (req): Promise<Where> => ({
  or: [
    { design: { exists: false } },
    { design: { not_in: UNSIGNED } },
    ...(req.user
      ? [
          { author: { equals: req.user.id } },
          { context: { in: [...contextIdsWith(await getScope(req), 'publish'), -1] } },
        ]
      : []),
  ],
}))

/** Profiles whose owner may be asked about: their own, and any that signs in no unsigned paper but those they publish. */
export const askOfOpenProfiles = answeredFrom(async (req): Promise<Where> => {
  const scope = await getScope(req)
  const publishes = new Set(contextIdsWith(scope, 'publish'))
  const closed = [...scope.tree.byId.keys()].filter((id) => isUnsignedDesign(scope.tree.designOf(id)) && !publishes.has(id))
  if (closed.length === 0) return { id: { exists: true } }
  const { docs } = await req.payload.find({
    collection: 'profiles',
    where: { contexts: { in: closed } },
    pagination: false,
    depth: 0,
    select: { name: true },
    overrideAccess: true,
    req,
  })
  const open: Where = { id: { not_in: [...docs.map((doc) => doc.id), -1] } }
  return req.user ? { or: [open, { owner: { equals: req.user.id } }] } : open
})
