import {
  ValidationError,
  type AccessResult,
  type CollectionBeforeChangeHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
} from 'payload'

import { hasRole, isEditorOrAdmin, isEditorOrAdminField, type Role } from '../access'
import { branchOf, idOf, licenceFor, refusal } from '../access/press'
import { can, contextIdsWith, getScope } from '../access/scope'
import { hasSubstance, LIMITS, SUBMISSION_STATES } from '../press/licence'

/**
 * Articles a foreign firm has handed in. The writer hands one in from the
 * article's editor, and from then on can't change it: what is read is what
 * is published. Staff publish the article, which passes it (Articles →
 * settlePress), or send it back with a note; until then the writer may
 * take it back, which deletes the record. A published article that its
 * writer has changed is handed in again the same way.
 */

const never: FieldAccess = () => false

const handIn: CollectionBeforeValidateHook = async ({ data, operation, req }) => {
  if (!data || operation !== 'create') return data
  const articleId = idOf(data.article)
  if (!req.user || articleId == null) throw refusal('Choose an article to hand in.', 400)
  const article = await req.payload.findByID({ collection: 'articles', id: articleId, draft: true, depth: 0, disableErrors: true, req })
  if (!article || idOf(article.author) !== req.user.id) throw refusal('Only its writer can hand an article in.')
  const scope = await getScope(req)
  const contextId = idOf(article.context)
  const branch = branchOf(scope.tree, contextId)
  if (branch == null) throw refusal('Only a licensed firm’s articles are handed in.', 400)
  const licence = await licenceFor(req, branch, req.user.id, idOf(article.licence))
  if (!can(scope, contextId, 'write') || licence?.state !== 'granted') {
    throw refusal('The firm has no licence in force, so nothing can be handed in.')
  }
  if (!article.title?.trim() || !hasSubstance(article.content)) throw refusal('Give it a title and a text first.', 400)
  if (article._status === 'published') throw refusal('It’s published as it stands. Change it first, then hand it in again.', 400)
  const { docs: waiting } = await req.payload.find({
    collection: 'press-submissions',
    where: { and: [{ submittedBy: { equals: req.user.id } }, { state: { equals: 'submitted' } }] },
    pagination: false,
    limit: 0,
    depth: 0,
    req,
  })
  if (waiting.some((entry) => idOf(entry.article) === articleId)) throw refusal('It’s handed in already.', 400)
  if (waiting.length >= LIMITS.waiting) throw refusal(`${LIMITS.waiting} of your articles are waiting already. Hand in the next when one has been read.`, 429)
  return { article: articleId, title: article.title, firm: licence.id, state: 'submitted', message: data.message, submittedBy: req.user.id, openKey: String(articleId) }
}

/** Set by the article's own hook as it is published. */
export const PASSING = 'azaniaPassing'

const answer: CollectionBeforeChangeHook = ({ data, operation, originalDoc, req }) => {
  if (operation === 'create' || !data.state || data.state === originalDoc?.state) return data
  if (originalDoc?.state !== 'submitted') throw refusal('This one has been answered already.', 400)
  if (data.state === 'passed' && !req.context[PASSING]) throw refusal('Publish the article: that passes it.', 400)
  if (data.state === 'returned' && !data.note?.trim()) {
    throw new ValidationError({ collection: 'press-submissions', errors: [{ path: 'note', message: 'Tell the writer what to change, or why it can’t appear.' }], req })
  }
  return { ...data, decidedAt: new Date().toISOString(), decidedBy: req.user?.id ?? null, openKey: null }
}

export const PressSubmissions: CollectionConfig = {
  slug: 'press-submissions',
  labels: { singular: 'Article handed in', plural: 'Articles handed in' },
  admin: {
    group: 'Foreign press',
    useAsTitle: 'title',
    defaultColumns: ['title', 'firm', 'state', 'submittedBy', 'createdAt'],
    description: 'Articles of foreign firms, waiting to be read. Open the article to publish it, which passes it, or to send it back with a note.',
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
    // Taking it back.
    delete: ({ req }): AccessResult => {
      if (hasRole(req.user, 'admin')) return true
      return req.user ? { and: [{ submittedBy: { equals: req.user.id } }, { state: { equals: 'submitted' } }] } : false
    },
  },
  hooks: { beforeValidate: [handIn], beforeChange: [answer] },
  fields: [
    // Nullable in the database, as with draft links: an article deleted leaves the record, not the delete refused.
    { name: 'article', type: 'relationship', relationTo: 'articles', access: { update: never }, admin: { readOnly: true } },
    { name: 'title', type: 'text', access: { create: never, update: never }, admin: { readOnly: true, description: 'As it was handed in.' } },
    { name: 'firm', type: 'relationship', relationTo: 'press-licences', access: { create: never, update: never }, admin: { readOnly: true } },
    { name: 'submittedBy', type: 'relationship', relationTo: 'users', label: 'Writer', access: { create: never, update: never }, admin: { readOnly: true } },
    { name: 'message', type: 'textarea', label: 'From the writer', maxLength: 500, access: { update: never }, admin: { readOnly: true } },
    {
      name: 'state',
      type: 'select',
      required: true,
      defaultValue: 'submitted',
      options: Object.entries(SUBMISSION_STATES).map(([value, label]) => ({ value, label })),
      access: { create: never, update: isEditorOrAdminField },
      admin: { description: 'To pass it, open the article and publish it.' },
    },
    { name: 'note', type: 'textarea', label: 'Note to the writer', maxLength: 1000, access: { create: never, update: isEditorOrAdminField }, admin: { description: 'Needed to send it back.' } },
    { name: 'decidedAt', type: 'date', access: { create: never, update: never }, admin: { readOnly: true } },
    { name: 'decidedBy', type: 'relationship', relationTo: 'users', access: { create: never, read: isEditorOrAdminField, update: never }, admin: { readOnly: true } },
    // The article while it waits, and empty after: unique, so it's never handed in twice at once.
    { name: 'openKey', type: 'text', unique: true, access: { create: never, read: isEditorOrAdminField, update: never }, admin: { hidden: true } },
  ],
  timestamps: true,
}
