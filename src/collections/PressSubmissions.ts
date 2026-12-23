import {
  ValidationError,
  type AccessResult,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
  type PayloadRequest,
} from 'payload'

import { hasRole, isEditorOrAdmin, isEditorOrAdminField, type Role } from '../access'
import { branchOf, DAY_MS, idOf, lastPublication, licenceFor, madeSince, refusal } from '../access/press'
import { can, contextIdsWith, getScope } from '../access/scope'
import { remakeBusiness } from '../lib/remakeBusiness'
import { hasSubstance, LIMITS, SUBMISSION_STATES, VOW } from '../press/licence'

/**
 * Every time a foreign firm published an article in Azeegle News: who did,
 * for which firm, and that they confirmed what publishing there asks (VOW,
 * src/press/licence.ts). Nobody reads it first: making the record is
 * publishing the article as it was last saved, in one step, and a change to
 * a published article is published the same way. Its writer may take it down
 * and publish it again (src/lib/pressOffice.ts → withdraw). Staff may take one
 * down with a note, which its writer can't undo; publishing it again
 * themselves puts it back. The records stay, whatever becomes of the article.
 */

const never: FieldAccess = () => false

/** Set while a record publishes or takes down its article, whose number it holds: the article's own hooks let that through (Articles.ts). */
export const PRESS_AT_WORK = 'azaniaPressAtWork'

const publish: CollectionBeforeValidateHook = async ({ data, operation, req }) => {
  if (!data || operation !== 'create') return data
  const articleId = idOf(data.article)
  if (!req.user || articleId == null) throw refusal('Choose an article to publish.', 400)
  const article = await req.payload.findByID({ collection: 'articles', id: articleId, draft: true, depth: 0, disableErrors: true, req })
  if (!article || idOf(article.author) !== req.user.id) throw refusal('Only its writer can publish an article.')
  const scope = await getScope(req)
  const contextId = idOf(article.context)
  const branch = branchOf(scope.tree, contextId)
  if (branch == null) throw refusal('Only a licensed firm’s articles are published this way.', 400)
  const licence = await licenceFor(req, branch, req.user.id, idOf(article.licence))
  if (!can(scope, contextId, 'write') || licence?.state !== 'granted') throw refusal('The firm has no licence in force, so nothing is published.')
  if (!article.title?.trim() || !hasSubstance(article.content)) throw refusal('Give it a title and a text first.', 400)
  if (article._status === 'published') throw refusal('It’s published as it stands. Change it first, then publish it again.', 400)
  if ((await lastPublication(req, articleId))?.state === 'returned') {
    throw refusal('The Government took this article down, so only the Government can put it back. Ask one of Azania’s editors.')
  }
  if (data.vow !== true) {
    throw new ValidationError({ collection: 'press-submissions', errors: [{ path: 'vow', message: 'Confirm that it says nothing negative about Azeegle directly. Nothing is published without it.' }], req })
  }
  if ((await madeSince(req, 'press-submissions', 'submittedBy', DAY_MS)) >= LIMITS.published) {
    throw refusal(`You’ve published ${LIMITS.published} times today, which is the most. Go on tomorrow.`, 429)
  }
  return { article: articleId, title: article.title, firm: licence.id, state: 'passed', vow: true, submittedBy: req.user.id }
}

const answer: CollectionBeforeChangeHook = ({ data, operation, originalDoc, req }) => {
  if (operation === 'create' || !data.state || data.state === originalDoc?.state) return data
  if (!req.context[PRESS_AT_WORK] && data.state !== 'withdrawn') {
    if (originalDoc?.state === 'withdrawn') throw refusal('Its writer has taken it down already.', 400)
    if (data.state === 'passed') throw refusal('Publish the article: that puts it back.', 400)
    if (!data.note?.trim()) {
      throw new ValidationError({ collection: 'press-submissions', errors: [{ path: 'note', message: 'Tell the writer why it’s taken down.' }], req })
    }
  }
  return { ...data, decidedAt: new Date().toISOString(), decidedBy: req.user?.id ?? null }
}

async function put(req: PayloadRequest, article: number, _status: 'published' | 'draft'): Promise<void> {
  req.context[PRESS_AT_WORK] = article
  try {
    await req.payload.update({ collection: 'articles', id: article, data: { _status }, depth: 0, req })
  } finally {
    req.context[PRESS_AT_WORK] = undefined
  }
}

/** The article follows its record: up as it's made, down as staff take it down. */
const carryOut: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  const article = idOf(doc.article)
  // Already at work: the article itself changed first (Articles.ts → settlePress).
  if (article == null || req.context[PRESS_AT_WORK]) return doc
  const down = operation !== 'create' && doc.state !== 'passed' && previousDoc?.state === 'passed'
  if (operation !== 'create' && !down) return doc
  await put(req, article, down ? 'draft' : 'published')
  // A branch opens with its first article and closes with its last, and the page of the company that owns the paper leads there.
  const { totalDocs } = await req.payload.count({ collection: 'press-licences', where: { and: [{ id: { equals: idOf(doc.firm) } }, { company: { exists: true } }] }, req })
  if (totalDocs) remakeBusiness()
  return doc
}

export const PressSubmissions: CollectionConfig = {
  slug: 'press-submissions',
  labels: { singular: 'Article published', plural: 'Articles published' },
  admin: {
    group: 'Foreign press',
    useAsTitle: 'title',
    defaultColumns: ['title', 'firm', 'state', 'submittedBy', 'createdAt'],
    description: 'Each time a foreign firm published an article in Azeegle News. Nobody reads them first. To take one down, open the article and say why.',
    hidden: ({ user }) => !hasRole(user as { role?: Role | null }, 'admin', 'editor'),
  },
  defaultSort: '-createdAt',
  access: {
    read: ({ req }): AccessResult => {
      if (hasRole(req.user, 'editor', 'admin')) return true
      return req.user ? { submittedBy: { equals: req.user.id } } : false
    },
    create: async ({ req }) => Boolean(req.user) && contextIdsWith(await getScope(req), 'write').length > 0,
    update: isEditorOrAdmin,
    delete: ({ req }) => hasRole(req.user, 'admin'),
  },
  hooks: { beforeValidate: [publish], beforeChange: [answer], afterChange: [carryOut] },
  fields: [
    // Nullable in the database, as with draft links: an article deleted leaves the record, not the delete refused.
    { name: 'article', type: 'relationship', relationTo: 'articles', access: { update: never }, admin: { readOnly: true } },
    { name: 'title', type: 'text', access: { create: never, update: never }, admin: { readOnly: true, description: 'As it was published.' } },
    { name: 'firm', type: 'relationship', relationTo: 'press-licences', access: { create: never, update: never }, admin: { readOnly: true } },
    { name: 'submittedBy', type: 'relationship', relationTo: 'users', label: 'Writer', access: { create: never, update: never }, admin: { readOnly: true } },
    { name: 'vow', type: 'checkbox', label: 'Confirmed', defaultValue: false, access: { update: never }, admin: { readOnly: true, description: `“${VOW}”` } },
    {
      name: 'state',
      type: 'select',
      required: true,
      defaultValue: 'passed',
      options: Object.entries(SUBMISSION_STATES).map(([value, label]) => ({ value, label })),
      access: { create: never, update: isEditorOrAdminField },
      admin: { description: 'Taking it down needs a note. To put it back, open the article and publish it.' },
    },
    { name: 'note', type: 'textarea', label: 'Note to the writer', maxLength: 1000, access: { create: never, update: isEditorOrAdminField }, admin: { description: 'Why it was taken down. The writer reads this.' } },
    { name: 'decidedAt', type: 'date', access: { create: never, update: never }, admin: { readOnly: true } },
    { name: 'decidedBy', type: 'relationship', relationTo: 'users', access: { create: never, read: isEditorOrAdminField, update: never }, admin: { readOnly: true } },
  ],
  timestamps: true,
}
