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
import { isOnSite, LIMITS, LINK_LENGTHS, LINK_STATES, VOW, webAddress } from '../press/licence'

/**
 * Links from firms that publish on their own website: a headline, a line
 * and an address there, shown in Azeegle News at once, when whoever puts one
 * up has confirmed what that asks (VOW, src/press/licence.ts). The server
 * never reads the page behind one, so nothing here says what is on it, now
 * or later. Whoever put it up may take it down again
 * (src/lib/pressOffice.ts → withdraw); staff may take it down with a note,
 * and then only they put it back. Text only: no picture and no words of the
 * other site's are kept.
 */

const never: FieldAccess = () => false

const invalid = (req: PayloadRequest, path: string, message: string) =>
  new ValidationError({ collection: 'news-links', errors: [{ path, message }], req })

/** One line of plain text, without what can't be seen or turns the line around. */
const line = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim() : ''

/** The words and the address, tidied and measured; who puts it up, for which firm, is the server's to say. */
const putUp: CollectionBeforeValidateHook = async ({ data, operation, originalDoc, req }) => {
  if (!data) return data
  if (operation === 'create') {
    if (!req.user) throw refusal('Sign in to put up a link.')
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
    Object.assign(data, { firm: licence.id, submittedBy: req.user.id, state: 'passed', publishedAt: new Date().toISOString() })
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
    const { docs } = await req.payload.find({
      collection: 'news-links',
      where: { and: [{ url: { equals: url.href } }, ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : [])] },
      select: { state: true, publishedAt: true },
      pagination: false,
      depth: 0,
      req,
    })
    if (docs.some(({ state }) => state === 'passed')) throw invalid(req, 'url', 'This page is shown already.')
    // One that was never shown was sent back in the days when staff read them first.
    if (docs.some(({ state, publishedAt }) => state === 'removed' && publishedAt) && !hasRole(req.user, 'editor', 'admin')) throw invalid(req, 'url', 'A link to this page was taken down. Ask one of Azania’s editors to put it back.')
  }
  if (operation === 'create' && data.vow !== true) throw invalid(req, 'vow', 'Confirm that it says nothing negative about Azeegle directly. Nothing is shown without it.')
  return data
}

const answer: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  if (operation === 'create' || !data.state || data.state === originalDoc?.state) return data
  if (originalDoc?.state === 'withdrawn') throw refusal('The firm has taken it down itself.', 400)
  if (data.state === 'removed' && !line(data.note)) throw invalid(req, 'note', 'Tell the firm why it’s taken down.')
  if (data.state === 'passed') {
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

const refreshIfShown: CollectionAfterDeleteHook = ({ doc }) => {
  if (doc.state === 'passed') refreshSite()
  return doc
}

export const NewsLinks: CollectionConfig = {
  slug: 'news-links',
  labels: { singular: 'Link away', plural: 'Links away' },
  admin: {
    group: 'Foreign press',
    useAsTitle: 'title',
    defaultColumns: ['title', 'firm', 'state', 'url', 'createdAt'],
    description:
      'Links to firms’ own websites in Azeegle News. The firms put them up themselves, and nobody looks first. To take one down, open it and say why.',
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
    delete: ({ req }) => hasRole(req.user, 'admin'),
  },
  hooks: { beforeValidate: [putUp], beforeChange: [answer], afterChange: [refresh], afterDelete: [refreshIfShown] },
  fields: [
    // Take it down, or put it back, in one step.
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
      label: 'Put up by',
      access: { create: never, read: ({ req, doc }) => hasRole(req.user, 'editor', 'admin') || (req.user != null && idOf(doc?.submittedBy) === req.user.id), update: never },
      admin: { readOnly: true },
    },
    {
      name: 'state',
      type: 'select',
      label: 'Now',
      required: true,
      defaultValue: 'passed',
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
      admin: { position: 'sidebar', description: 'Needed to take it down. Only the firm sees it.' },
    },
    {
      name: 'vow',
      type: 'checkbox',
      label: 'Confirmed',
      defaultValue: false,
      access: { read: isEditorOrAdminField, update: never },
      admin: { position: 'sidebar', readOnly: true, description: `“${VOW}”` },
    },
    { name: 'publishedAt', type: 'date', index: true, access: { create: never, update: never }, admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.publishedAt) } },
    { name: 'decidedAt', type: 'date', access: { create: never, read: isEditorOrAdminField, update: never }, admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.decidedAt) } },
    { name: 'decidedBy', type: 'relationship', relationTo: 'users', access: { create: never, read: isEditorOrAdminField, update: never }, admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.decidedBy) } },
  ],
  timestamps: true,
}
