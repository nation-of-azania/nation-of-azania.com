import type { CollectionBeforeDeleteHook, CollectionBeforeValidateHook, CollectionConfig, Field, PayloadRequest, Where } from 'payload'

import { hasRole, isAdmin, isAdminField, type Role } from '../access'
import { ABOUT_MAX, AWNINGS, isPublic, MOTTO_MAX, NAME_MAX, nameKey, REASON_MAX, ROLE_MAX, SIGNS, slugOf, STATES, TRADES } from '../business/rules'
import { refreshSite } from '../hooks/refreshSite'
import { remakeBusiness } from '../lib/remakeBusiness'
import { SERVERS_OWN } from './maps/shared'

/**
 * The companies of Azeegle Business (src/business/rules.ts), and who they
 * belong to and who works there. Everyone reads what's registered; players
 * change their own through src/lib/business.ts alone, which knows the rules,
 * so here, in the admin and over the API, only admins write.
 */

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ label, value }))
/** Editors have no say over companies, so they'd find nothing here to change. */
const hidden = ({ user }: { user: unknown }) => !hasRole(user as { role?: Role | null }, 'admin')
const setByServer = { create: () => false, update: () => false }

const LISTED: Where = { state: { in: ['registered', 'closed'] } }

/** The name's key and the address follow the name; the address only if none is given, so links keep. */
const fromName: CollectionBeforeValidateHook = ({ data, originalDoc }) => {
  if (!data?.name) return data
  const key = nameKey(data.name)
  const slug = data.slug || originalDoc?.slug || slugOf(data.name)
  return { ...data, nameKey: key, slug: slugOf(slug) }
}

/** Only what whoever is named has agreed to, among companies the register shows. */
const AGREED: Where[] = [
  { agreed: { equals: true } },
  { 'company.state': { in: ['registered', 'closed'] } },
  { or: [{ holder: { exists: false } }, { 'holder.state': { in: ['registered', 'closed'] } }] },
]

/** Azeegle News names the company that owns a paper: made again when that company changes or goes, and only if there is such a paper. */
async function refreshPapers(req: PayloadRequest, company: number | string): Promise<void> {
  const { totalDocs } = await req.payload.count({ collection: 'press-licences', where: { company: { equals: company } }, overrideAccess: true, req })
  if (totalDocs) refreshSite()
}

/** The places on the map that name a company, by id. */
async function placesOf(req: PayloadRequest, company: number): Promise<number[]> {
  const { docs } = await req.payload.find({ collection: 'places', where: { company: { equals: company } }, select: {}, limit: 0, pagination: false, depth: 0, overrideAccess: true, req })
  return docs.map(({ id }) => id)
}

/**
 * A tie needs both its ends: they go before the company does. A shop or a
 * paper of its stays, without its name; a place it owned is nobody's, and
 * one it was asked for isn't asked for any more. Its stamp books go too.
 */
const untie: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await refreshPapers(req, id)
  const places = { collection: 'places', depth: 0, trash: true, overrideAccess: true, req, context: { [SERVERS_OWN]: true } } as const
  await req.payload.update({ ...places, where: { company: { equals: id } }, data: { company: null, companyOwns: false } })
  await req.payload.update({ ...places, where: { companyAsked: { equals: id } }, data: { ownerAsked: null, companyAsked: null } })
  await req.payload.delete({ collection: 'company-books', where: { company: { equals: id } }, overrideAccess: true, req })
  await req.payload.delete({ collection: 'company-ties', where: { or: [{ company: { equals: id } }, { holder: { equals: id } }] }, overrideAccess: true, req })
}

export const Companies: CollectionConfig = {
  slug: 'companies',
  labels: { singular: 'Company', plural: 'Companies' },
  admin: {
    useAsTitle: 'name',
    group: 'Azeegle Business',
    hidden,
    defaultColumns: ['name', 'state', 'trade', 'town', 'keeper'],
    description: 'The register at /business. Players found their own; to take one out of it, strike it at /business/desk.',
  },
  access: {
    read: ({ req }) => hasRole(req.user, 'admin') || LISTED,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeValidate: [fromName],
    beforeDelete: [untie],
    afterChange: [
      async ({ doc, operation, previousDoc, req }) => {
        const renamed = operation === 'update' && (['name', 'slug', 'state'] as const).some((key) => doc[key] !== previousDoc?.[key])
        if (isPublic(doc.state) || isPublic(previousDoc?.state)) remakeBusiness(renamed ? await placesOf(req, doc.id) : [])
        if (renamed) await refreshPapers(req, doc.id)
        return doc
      },
    ],
    afterDelete: [
      ({ doc }) => {
        remakeBusiness()
        return doc
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true, maxLength: NAME_MAX },
    { name: 'nameKey', type: 'text', unique: true, index: true, access: { ...setByServer, read: isAdminField }, admin: { hidden: true } },
    { name: 'slug', type: 'text', required: true, unique: true, index: true, admin: { position: 'sidebar', description: 'Its address, /business/…. From its name if left empty.' } },
    {
      name: 'state',
      type: 'select',
      required: true,
      defaultValue: 'registered',
      index: true,
      options: options({ registered: 'Registered', closed: 'Closed', struck: 'Struck from the register' } satisfies Record<(typeof STATES)[number], string>),
      admin: { position: 'sidebar' },
    },
    { name: 'reason', type: 'textarea', maxLength: REASON_MAX, access: { read: isAdminField }, admin: { position: 'sidebar', description: 'Why it was struck. Its keeper reads this.' } },
    { name: 'motto', type: 'text', maxLength: MOTTO_MAX },
    { name: 'about', type: 'textarea', maxLength: ABOUT_MAX },
    { name: 'trade', type: 'select', required: true, defaultValue: 'other', options: options(TRADES) },
    {
      type: 'row',
      fields: [
        { name: 'awning', type: 'select', required: true, defaultValue: 'sea', options: options(AWNINGS), admin: { width: '50%' } },
        { name: 'sign', type: 'select', required: true, defaultValue: 'sun', options: options(SIGNS), label: 'In the window', admin: { width: '50%' } },
      ],
    },
    { name: 'town', type: 'text', maxLength: 40, admin: { description: 'The town it’s at home in, as the Rulercraft map writes it.' } },
    { name: 'townKey', type: 'text', index: true, admin: { readOnly: true, position: 'sidebar', description: 'That town, by Towny’s id.' } },
    {
      name: 'keeper',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      access: { read: isAdminField },
      admin: { position: 'sidebar', description: 'The account that looks after its page. Not shown to readers.' },
    },
    { name: 'offeredTo', type: 'text', maxLength: 17, access: { read: isAdminField }, admin: { position: 'sidebar', description: 'The player its keeper is handing it to, until they take it.' } },
    { name: 'registeredAt', type: 'date', admin: { position: 'sidebar' } },
    { name: 'closedAt', type: 'date', admin: { position: 'sidebar' } },
  ] satisfies Field[],
  timestamps: true,
}

export const CompanyTies: CollectionConfig = {
  slug: 'company-ties',
  typescript: { interface: 'CompanyTie' },
  labels: { singular: 'Company tie', plural: 'Company ties' },
  admin: {
    group: 'Azeegle Business',
    hidden,
    defaultColumns: ['company', 'kind', 'player', 'holder', 'share', 'role', 'agreed'],
    description: 'Who owns a company, and who works there. Shown once whoever is named has agreed.',
  },
  access: {
    read: ({ req }) => hasRole(req.user, 'admin') || { and: AGREED },
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    afterChange: [
      ({ doc, previousDoc }) => {
        if (doc.agreed || previousDoc?.agreed) remakeBusiness()
        return doc
      },
    ],
    afterDelete: [
      ({ doc }) => {
        if (doc.agreed) remakeBusiness()
        return doc
      },
    ],
  },
  fields: [
    { name: 'company', type: 'relationship', relationTo: 'companies', required: true, index: true },
    { name: 'kind', type: 'select', required: true, defaultValue: 'owner', options: options({ owner: 'Owns it', staff: 'Works there' }) },
    { name: 'player', type: 'text', maxLength: 17, index: true, admin: { description: 'By their name in the game. Empty when a company is the owner.' } },
    { name: 'holder', type: 'relationship', relationTo: 'companies', index: true, admin: { description: 'The company that owns it.', condition: (data) => data?.kind === 'owner' } },
    { name: 'share', type: 'number', min: 1, max: 100, admin: { description: 'In per cent, if said.', condition: (data) => data?.kind === 'owner' } },
    { name: 'role', type: 'text', maxLength: ROLE_MAX, admin: { description: '“Founder”, “Head baker”.' } },
    { name: 'agreed', type: 'checkbox', defaultValue: false, index: true, access: { update: isAdminField } },
  ],
  timestamps: true,
}
