import {
  ValidationError,
  type AccessResult,
  type CollectionAfterChangeHook,
  type CollectionAfterDeleteHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
  type PayloadRequest,
} from 'payload'

import { hasRole, isEditorOrAdmin, isEditorOrAdminField, type Role } from '../access'
import { DAY_MS, idOf, madeSince, refusal } from '../access/press'
import { refreshSite } from '../hooks/refreshSite'
import { isOnSite, LIMITS, LINK_LENGTHS, LINK_STATES, linkMayBecome, webAddress, type LinkState } from '../press/licence'

/**
 * Links from firms that publish on their own website: a headline, a line
 * and an address there, which staff pass before Azeegle News shows it. The
 * server never reads the page behind one, so nothing here says what is on
 * it, now or later; what staff do is look, and take a link down when it has
 * changed. Text only: no picture and no words of the other site's are kept.
 */

const never: FieldAccess = () => false

const invalid = (req: PayloadRequest, path: string, message: string) =>
  new ValidationError({ collection: 'news-links', errors: [{ path, message }], req })

/** One line of plain text, without what can't be seen or turns the line around. */
const line = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim() : ''

/** The words and the address, tidied and measured; who hands it in, for which firm, is the server's to say. */
const handIn: CollectionBeforeValidateHook = async ({ data, operation, originalDoc, req }) => {
  if (!data) return data
  if (operation === 'create') {
    if (!req.user) throw refusal('Sign in to hand a link in.')
    const { docs } = await req.payload.find({
      collection: 'press-licences',
      where: {
        and: [
          { state: { equals: 'granted' } },
          { outlet: { equals: 'website' } },
          { or: [{ holder: { equals: req.user.id } }, { writers: { in: [req.user.id] } }] },
        ],
      },
      limit: 1,
      pagination: false,
      depth: 0,
      req,
    })
    const licence = docs[0]
    if (!licence) throw refusal('Links are for firms licensed to publish on their own website, while the licence is in force.')
    if ((await madeSince(req, 'news-links', 'submittedBy', DAY_MS)) >= LIMITS.links) throw refusal(`${LIMITS.links} links in a day is the most. Go on tomorrow.`, 429)
    const { totalDocs: waiting } = await req.payload.count({
      collection: 'news-links',
      where: { and: [{ firm: { equals: licence.id } }, { state: { equals: 'submitted' } }] },
      req,
    })
    if (waiting >= LIMITS.waiting) throw refusal(`${LIMITS.waiting} of your links are waiting already. Hand in the next when one has been read.`, 429)
    Object.assign(data, { firm: licence.id, submittedBy: req.user.id, state: 'submitted' })
  }

  for (const key of ['title', 'line'] as const) {
    if (operation === 'update' && data[key] === undefined) continue
    data[key] = line(data[key])
    const [least, most] = LINK_LENGTHS[key]
    if (data[key].length < least || data[key].length > most) throw invalid(req, key, least ? `Write ${least} to ${most} characters.` : `Keep it to ${most} characters.`)
  }
  if (operation === 'create' || data.url !== undefined) {
    const url = webAddress(data.url)
    if (!url) throw invalid(req, 'url', 'Give the full address of the page, starting with https://.')
    const licence = await req.payload.findByID({ collection: 'press-licences', id: idOf(data.firm ?? originalDoc?.firm) ?? -1, depth: 0, disableErrors: true, req })
    if (!isOnSite(url, licence?.website)) throw invalid(req, 'url', 'Link to a page on the website your licence is for.')
    data.url = url.href
    const { totalDocs } = await req.payload.count({
      collection: 'news-links',
      where: { and: [{ url: { equals: url.href } }, { state: { in: ['submitted', 'passed'] } }, ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : [])] },
      req,
    })
    if (totalDocs > 0) throw invalid(req, 'url', 'This page is handed in or shown already.')
  }
  return data
}

const answer: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  if (operation === 'create' || !data.state || data.state === originalDoc?.state) return data
  const [from, to] = [originalDoc?.state, data.state] as [LinkState, LinkState]
  if (!linkMayBecome(from, to)) throw invalid(req, 'state', 'That has been answered already.')
  if (to !== 'passed' && (!line(data.note) || (from !== 'submitted' && data.note === originalDoc?.note))) {
    throw invalid(req, 'note', to === 'returned' ? 'Tell the firm what to change, or why it can’t appear.' : 'Tell the firm why it’s taken down.')
  }
  if (to === 'passed') {
    const licence = await req.payload.findByID({ collection: 'press-licences', id: idOf(originalDoc?.firm) ?? -1, depth: 0, disableErrors: true, req })
    if (licence?.state !== 'granted') throw refusal('The firm’s licence isn’t in force, so nothing of it is published.', 400)
    data.publishedAt = originalDoc?.publishedAt ?? new Date().toISOString()
    data.note = null
  }
  return { ...data, decidedAt: new Date().toISOString(), decidedBy: req.user?.id ?? null }
}

const refresh: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  if (doc.state === 'passed' || previousDoc?.state === 'passed') refreshSite()
  return doc
}

// Only one that was shown: the others are their firm's to take back as often as they like, and remaking the site's pages costs.
const refreshIfShown: CollectionAfterDeleteHook = ({ doc }) => {
  if (doc.state === 'passed') refreshSite()
  return doc
}

export const NewsLinks: CollectionConfig = {
  slug: 'news-links',
  labels: { singular: 'Link handed in', plural: 'Links handed in' },
  admin: {
    group: 'Foreign press',
    useAsTitle: 'title',
    defaultColumns: ['title', 'firm', 'state', 'url', 'createdAt'],
    description:
      'Links from firms with their own website, for Azeegle News. Open the page before you pass one. It can change afterwards: to take a link down, set it to Taken down.',
    hidden: ({ user }) => !hasRole(user as { role?: Role | null }, 'admin', 'editor'),
  },
  defaultSort: '-createdAt',
  access: {
    read: ({ req }): AccessResult => {
      if (hasRole(req.user, 'editor', 'admin')) return true
      const shown = { state: { equals: 'passed' } }
      return req.user ? { or: [shown, { submittedBy: { equals: req.user.id } }] } : shown
    },
    create: ({ req }) => Boolean(req.user),
    update: isEditorOrAdmin,
    // Taking it back.
    delete: ({ req }): AccessResult => {
      if (hasRole(req.user, 'admin')) return true
      return req.user ? { and: [{ submittedBy: { equals: req.user.id } }, { state: { equals: 'submitted' } }] } : false
    },
  },
  hooks: { beforeValidate: [handIn], beforeChange: [answer], afterChange: [refresh], afterDelete: [refreshIfShown] },
  fields: [
    // Pass it, send it back or take it down in one step.
    { name: 'linkDesk', type: 'ui', admin: { position: 'sidebar', components: { Field: '/components/admin/LinkDesk#LinkDesk' } } },
    { name: 'title', type: 'text', label: 'Headline', required: true, maxLength: LINK_LENGTHS.title[1] },
    { name: 'line', type: 'text', label: 'One line about it', maxLength: LINK_LENGTHS.line[1] },
    { name: 'url', type: 'text', label: 'Address', required: true, maxLength: LINK_LENGTHS.url[1], index: true },
    // Nullable in the database, so that an account or a licence can go; the record stays.
    { name: 'firm', type: 'relationship', relationTo: 'press-licences', access: { create: never, update: never }, admin: { readOnly: true } },
    {
      name: 'submittedBy',
      type: 'relationship',
      relationTo: 'users',
      label: 'Handed in by',
      access: { create: never, read: ({ req, doc }) => hasRole(req.user, 'editor', 'admin') || (req.user != null && idOf(doc?.submittedBy) === req.user.id), update: never },
      admin: { readOnly: true },
    },
    {
      name: 'state',
      type: 'select',
      label: 'Decision',
      required: true,
      defaultValue: 'submitted',
      options: Object.entries(LINK_STATES).map(([value, label]) => ({ value, label })),
      access: { create: never, update: isEditorOrAdminField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'note',
      type: 'textarea',
      label: 'Note to the firm',
      maxLength: 1000,
      access: { create: never, read: ({ req, doc }) => hasRole(req.user, 'editor', 'admin') || (req.user != null && idOf(doc?.submittedBy) === req.user.id), update: isEditorOrAdminField },
      admin: { position: 'sidebar', description: 'Needed to send it back or take it down. Only the firm sees it.' },
    },
    { name: 'publishedAt', type: 'date', index: true, access: { create: never, update: never }, admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.publishedAt) } },
    { name: 'decidedAt', type: 'date', access: { create: never, read: isEditorOrAdminField, update: never }, admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.decidedAt) } },
    { name: 'decidedBy', type: 'relationship', relationTo: 'users', access: { create: never, read: isEditorOrAdminField, update: never }, admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.decidedBy) } },
  ],
  timestamps: true,
}
