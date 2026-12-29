import {
  ValidationError,
  type AccessResult,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
  type PayloadRequest,
} from 'payload'

import { hasRole, isAdminField, isEditorOrAdmin, isEditorOrAdminField, type Role } from '../access'
import { DAY_MS, idOf, madeSince, peopleOf, refusal, sanctionsOn } from '../access/press'
import { getScope } from '../access/scope'
import { isForeignDesign } from '../contexts/designs'
import { slugify } from '../fields/slug'
import { refreshSite } from '../hooks/refreshSite'
import { remakeBusiness } from '../lib/remakeBusiness'
import { playerNames } from '../maps/cartography'
import { holdsPlace, LENGTHS, LICENCE_STATES, LIMITS, mayBecome, NAME, nameTrouble, needsReason, OUTLETS, webAddress, type LicenceState } from '../press/licence'
import type { PressLicence, User } from '../payload-types'
import { PRESS_AT_WORK } from './PressSubmissions'

/**
 * Licences for foreign press: a firm from another nation, run by a player
 * with an account, asks Azania for leave to publish in Azeegle News, and
 * staff grant, refuse, suspend or withdraw it. This record is the whole of
 * the arrangement. For a firm that publishes with Azeegle, granting it opens
 * its nation's branch if there is none yet (a context under Azeegle News,
 * shared by the nation's firms), lets the firm's people write drafts there
 * and makes their bylines; suspending or withdrawing it takes that back. A
 * firm with its own website puts up links to it instead
 * (src/collections/NewsLinks.ts). Nobody sets any of it by hand, and nobody from the firm
 * can change a word of it. What each state means for what was published is
 * in src/press/licence.ts.
 */

const staff = (req: PayloadRequest) => hasRole(req.user, 'editor', 'admin')
const never: FieldAccess = () => false
const staffWrite = { create: isEditorOrAdminField, update: isEditorOrAdminField }
const staffOnly = { ...staffWrite, read: isEditorOrAdminField }

const invalid = (req: PayloadRequest, path: string, message: string) =>
  new ValidationError({ collection: 'press-licences', errors: [{ path, message }], req })

/** One line of text: trimmed, its spaces and line breaks made single. */
const line = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

/**
 * What the applicant says is tidied and measured, and what they may not say
 * is set for them: who they are, and that nothing is decided yet. One
 * application or licence at a time (openKey makes sure of it in the
 * database), and only so many in a month.
 */
const apply: CollectionBeforeValidateHook = async ({ data, operation, originalDoc, req }) => {
  if (!data) return data
  const said = (key: 'name' | 'motto' | 'covers' | 'home' | 'people') => line(data[key] ?? originalDoc?.[key])
  for (const key of ['name', 'motto', 'covers', 'home', 'people'] as const) if (data[key] !== undefined) data[key] = line(data[key])

  if (operation === 'create') {
    if (req.user && !staff(req)) {
      const names = playerNames(req.user as User)
      if (names.length === 0) throw refusal('Your account needs the player you play as first: a licence is given to a player.', 400)
      if ((await madeSince(req, 'press-licences', 'holder', 30 * DAY_MS)) >= LIMITS.applications) {
        throw refusal('That’s enough applications for one month. Try again later.', 429)
      }
      Object.assign(data, { holder: req.user.id, writers: [], state: 'applied', publisher: names[0] })
    }
    data.state ??= 'applied'
    const holder = idOf(data.holder)
    if (holder == null) throw invalid(req, 'holder', 'Choose the account the licence is for.')
    if (!data.publisher) {
      const account = await req.payload.findByID({ collection: 'users', id: holder, depth: 0, disableErrors: true, req })
      data.publisher = (account && (playerNames(account)[0] ?? account.name)) || null
    }
    const { totalDocs } = await req.payload.count({ collection: 'press-licences', where: { openKey: { equals: String(holder) } }, req })
    if (totalDocs > 0) throw refusal('There is an application or a licence for this account already.', 400)
  }

  const nameChanged = operation === 'create' || said('name') !== originalDoc?.name
  if (nameChanged) {
    const { tree } = await getScope(req)
    const trouble = nameTrouble(said('name'), tree.roots.map((root) => root.name))
    if (trouble) throw invalid(req, 'name', trouble)
  }
  const settled = originalDoc?.number ? originalDoc : null
  if (settled && ((data.outlet && data.outlet !== settled.outlet) || said('home') !== settled.home)) {
    throw refusal('A licence is for one nation and one way of publishing. For another, withdraw it and have the firm apply again.', 400)
  }
  if ((data.outlet ?? originalDoc?.outlet) === 'website') {
    const url = webAddress(data.website ?? originalDoc?.website)
    if (!url) throw invalid(req, 'website', 'Give the full address of the firm’s website, starting with https://.')
    if (data.website !== undefined) data.website = url.href
  } else if (data.website !== undefined) data.website = null
  if (!NAME.test(said('home'))) throw invalid(req, 'home', 'Use letters, digits, spaces and simple punctuation.')
  for (const key of ['covers', 'home', 'people'] as const) {
    const [least, most] = LENGTHS[key]
    if (said(key).length < least || said(key).length > most) throw invalid(req, key, `Write ${least} to ${most} characters.`)
  }
  if (said('motto').length > LENGTHS.motto[1]) throw invalid(req, 'motto', `Keep it to ${LENGTHS.motto[1]} characters.`)
  if (/azania/i.test(said('home'))) throw invalid(req, 'home', 'A licence is for a firm from outside Azania. Azania’s own people write in its own papers.')
  return data
}

/** The next free number of the year. */
async function nextNumber(req: PayloadRequest, year: number): Promise<number> {
  const { docs } = await req.payload.find({
    collection: 'press-licences',
    where: { year: { equals: year } },
    sort: '-number',
    limit: 1,
    pagination: false,
    depth: 0,
    select: { number: true },
    req,
  })
  return (docs[0]?.number ?? 0) + 1
}

/** The branch of a nation in Azeegle News: the one there is, or a new one named after it, at an address nothing else has. Readers see it from its first article on (src/lib/press.ts). */
async function branchFor(req: PayloadRequest, nation: string): Promise<number> {
  const { tree } = await getScope(req)
  const root = tree.roots.find((context) => isForeignDesign(context.design))
  if (!root) throw refusal('There is nowhere to open the branch yet: make a top-level context with the Azeegle News design first.', 400)
  const key = (name: string) => slugify(name.normalize('NFKD').replace(/\p{M}/gu, '')) || name.toLowerCase()
  const branches = tree.childrenOf(root.id)
  const found = branches.find((context) => key(context.name) === key(nation))
  if (found) return found.id
  const { docs: pages } = await req.payload.find({ collection: 'pages', where: { context: { equals: root.id } }, pagination: false, depth: 0, select: { slug: true }, req })
  const taken = new Set([...branches.map((context) => context.slug), ...pages.map((page) => page.slug), 'articles', 'sanctions'])
  const base = slugify(nation) || 'branch'
  let slug = base
  for (let count = 2; taken.has(slug); count += 1) slug = `${base}-${count}`
  const branch = await req.payload.create({ collection: 'contexts', data: { name: nation, slug, parent: root.id }, depth: 0, req })
  return branch.id
}

/**
 * A decision. Staff alone reach this with a new state: an applicant's is
 * set above, and nobody else may update. Granting a licence to someone on a
 * sanction list has to be meant.
 */
const decide: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  const before = operation === 'create' ? 'applied' : ((originalDoc?.state ?? 'applied') as LicenceState)
  const state = (data.state ?? before) as LicenceState
  const licence = { ...originalDoc, ...data } as PressLicence
  if (state !== before) {
    if (!mayBecome(before, state)) throw invalid(req, 'state', `A licence that is ${before} can’t become ${state}.`)
    const fresh = line(data.reason) && data.reason !== originalDoc?.reason
    if (needsReason(state) && !fresh) throw invalid(req, 'reason', 'Give the firm a reason. It’s shown to its people, and to nobody else.')
    // An old reason says nothing about a licence that is good again.
    if (state === 'granted' && !fresh) data.reason = null
    if (state === 'granted') {
      const hits = await sanctionsOn(req, peopleOf(licence), licence.home)
      if (hits.length > 0 && !licence.despiteSanctions) {
        const who = [...new Set(hits.map((hit) => `${hit.name} is on “${hit.list}”`))].join('; ')
        throw invalid(req, 'despiteSanctions', `${who}. Tick this to grant the licence all the same.`)
      }
    }
    data.decidedAt = new Date().toISOString()
    data.decidedBy = req.user?.id ?? null
  }
  if (state === 'granted') {
    if (!licence.number) {
      const year = new Date().getUTCFullYear()
      Object.assign(data, { year, number: await nextNumber(req, year), grantedAt: new Date().toISOString() })
    }
    if (licence.outlet === 'azeegle' && idOf(licence.context) == null) data.context = await branchFor(req, licence.home)
  }
  const holder = idOf(licence.holder)
  data.openKey = holdsPlace(state) && holder != null ? String(holder) : null
  return data
}

/**
 * Who may write in a branch follows the licences: the people of every firm
 * granted one there, and nobody else. Each still sees only their own drafts.
 */
async function settleAccess(req: PayloadRequest, branch: number): Promise<void> {
  const { docs: licences } = await req.payload.find({
    collection: 'press-licences',
    where: { and: [{ context: { equals: branch } }, { state: { equals: 'granted' } }, { outlet: { equals: 'azeegle' } }] },
    pagination: false,
    limit: 0,
    depth: 0,
    req,
  })
  const people = [...new Set(licences.flatMap(peopleOf))]
  const { docs } = await req.payload.find({
    collection: 'users',
    where: { or: [{ 'contextAccess.context': { equals: branch } }, ...(people.length ? [{ id: { in: people } }] : [])] },
    pagination: false,
    limit: 0,
    depth: 0,
    req,
  })
  for (const user of docs) {
    // Staff write everywhere already.
    const writes = people.includes(user.id) && !hasRole(user, 'editor', 'admin')
    const grants = user.contextAccess ?? []
    const here = grants.filter((grant) => idOf(grant.context) === branch)
    if (writes ? here.length === 1 && here[0].level === 'write' : here.length === 0) continue
    const others = grants.filter((grant) => idOf(grant.context) !== branch)
    await req.payload.update({
      collection: 'users',
      id: user.id,
      data: { contextAccess: writes ? [...others, { context: branch, level: 'write' }] : others },
      depth: 0,
      req,
    })
  }
}

/** Each of the firm's people signs as the player they are, for the firm. They can't change it (src/collections/Profiles.ts). */
async function settleBylines(req: PayloadRequest, branch: number, people: number[], firm: string): Promise<void> {
  const { docs: profiles } = await req.payload.find({ collection: 'profiles', where: { contexts: { in: [branch] } }, pagination: false, limit: 0, depth: 0, req })
  for (const id of people) {
    const user = await req.payload.findByID({ collection: 'users', id, depth: 0, disableErrors: true, req })
    if (!user) continue
    const own = profiles.find((profile) => idOf(profile.owner) === id)
    const names = playerNames(user)
    if (own) {
      if (own.title !== firm || !own.active) await req.payload.update({ collection: 'profiles', id: own.id, data: { title: firm, active: true }, depth: 0, req })
    } else {
      await req.payload.create({
        collection: 'profiles',
        data: { name: names[0] ?? user.name, title: firm, contexts: [branch], owner: id, minecraftName: user.minecraftName ?? null, active: true },
        depth: 0,
        req,
      })
    }
  }
}

/** Takes down what the firm published. Its articles stay as drafts, which it may publish again itself once it has a licence again; its links stay as records. */
async function takeDown(req: PayloadRequest, firm: number, reason: string): Promise<void> {
  const all = { pagination: false, limit: 0, depth: 0, req } as const
  const { docs: articles } = await req.payload.find({
    collection: 'articles',
    where: { and: [{ licence: { equals: firm } }, { _status: { equals: 'published' } }] },
    select: { title: true },
    ...all,
  })
  try {
    for (const { id } of articles) {
      req.context[PRESS_AT_WORK] = id
      await req.payload.update({ collection: 'articles', id, data: { _status: 'draft' }, depth: 0, req })
    }
  } finally {
    req.context[PRESS_AT_WORK] = undefined
  }
  const { docs: links } = await req.payload.find({ collection: 'news-links', where: { and: [{ firm: { equals: firm } }, { state: { equals: 'passed' } }] }, ...all })
  for (const { id } of links) await req.payload.update({ collection: 'news-links', id, data: { state: 'removed', note: reason }, depth: 0, req })
}

const carryOut: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const licence = doc as PressLicence
  const changed = licence.state !== previousDoc?.state
  const branch = idOf(licence.context)
  if (branch != null) {
    await settleAccess(req, branch)
    if (licence.state === 'granted') await settleBylines(req, branch, peopleOf(licence), licence.name)
  }
  if (changed && licence.state === 'withdrawn') await takeDown(req, licence.id, licence.reason ?? 'The licence was withdrawn.')
  // Readers see something of a licence only once it was granted.
  if (licence.number) {
    refreshSite()
    // A company's page lists the papers it owns.
    if (licence.company || previousDoc?.company) remakeBusiness()
  }
  return doc
}

/** A licence that was ever granted is withdrawn, not deleted: what was published under it would be left with nobody answerable for it. */
const keepLicences: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const licence = await req.payload.findByID({ collection: 'press-licences', id, depth: 0, disableErrors: true, req })
  if (licence?.number) throw refusal('This licence was granted once. Withdraw it instead.', 400)
}

export const PressLicences: CollectionConfig = {
  slug: 'press-licences',
  // Through an article or a link readers may learn the firm's name, and nothing of what was decided about it or why.
  defaultPopulate: { name: true },
  labels: { singular: 'Press licence', plural: 'Press licences' },
  admin: {
    group: 'Foreign press',
    useAsTitle: 'name',
    defaultColumns: ['name', 'state', 'publisher', 'home', 'updatedAt'],
    description:
      'Firms from abroad that appear, or ask to appear, in Azeegle News: with articles in their nation’s branch, or with links to their own website. A licence is the one thing you decide: from then on a firm publishes itself.',
    hidden: ({ user }) => !hasRole(user as { role?: Role | null }, 'admin', 'editor'),
  },
  access: {
    read: ({ req }): AccessResult => {
      if (staff(req)) return true
      return req.user ? { or: [{ holder: { equals: req.user.id } }, { writers: { in: [req.user.id] } }] } : false
    },
    create: ({ req }) => Boolean(req.user),
    update: isEditorOrAdmin,
    delete: ({ req }) => hasRole(req.user, 'admin'),
  },
  indexes: [{ fields: ['year', 'number'], unique: true }],
  hooks: {
    beforeValidate: [apply],
    beforeChange: [decide],
    afterChange: [carryOut],
    beforeDelete: [keepLicences],
  },
  fields: [
    // Who is asking, as the site knows them, and whether they're on a sanction list. Staff's eyes only.
    { name: 'vetting', type: 'ui', admin: { components: { Field: '/components/admin/PressVetting#PressVetting' } } },
    { name: 'name', type: 'text', label: 'Name of the firm', required: true, maxLength: LENGTHS.name[1], admin: { description: 'As readers see it on everything the firm publishes.' } },
    { name: 'motto', type: 'text', maxLength: LENGTHS.motto[1], admin: { description: 'One line that goes with the name. Optional.' } },
    {
      name: 'outlet',
      type: 'select',
      label: 'Publishes',
      required: true,
      defaultValue: 'azeegle',
      options: Object.entries(OUTLETS).map(([value, label]) => ({ value, label })),
    },
    {
      name: 'website',
      type: 'text',
      label: 'Its website',
      maxLength: 500,
      admin: { condition: (data) => data?.outlet === 'website', description: 'Links are taken from this website only. Look at it before granting.' },
    },
    { name: 'covers', type: 'textarea', label: 'What it covers', required: true, maxLength: LENGTHS.covers[1], admin: { description: 'Shown to readers.' } },
    {
      type: 'row',
      fields: [
        {
          name: 'publisher',
          type: 'text',
          label: 'Published by',
          maxLength: 40,
          access: staffWrite,
          admin: { width: '50%', description: 'The player who answers for it, as readers see them.' },
        },
        { name: 'home', type: 'text', label: 'Nation', required: true, maxLength: LENGTHS.home[1], admin: { width: '50%', description: 'Where the firm is from, or its town if that has none. The branch in Azeegle News is named after it, so correct it before granting.' } },
      ],
    },
    {
      // Whose paper it is, among the companies of Azeegle Business: optional, and the firm's to say (src/lib/pressOffice.ts → setOwner).
      name: 'company',
      type: 'relationship',
      relationTo: 'companies',
      label: 'Owned by',
      index: true,
      // Companies are their keepers' and the admins': an editor decides on the licence, not on whose paper it is.
      access: { create: isAdminField, update: isAdminField },
      // No filterOptions: they'd be checked at every change, and a company that closed would keep staff from suspending the licence.
      admin: { description: 'The company in the register of Azeegle Business that owns the paper, if any. Its holder names one they keep; readers see it while that company is open.' },
    },
    { name: 'people', type: 'textarea', label: 'Who runs it', required: true, maxLength: LENGTHS.people[1], admin: { description: 'In the applicant’s words. Only staff and the firm see it.' } },
    {
      name: 'state',
      type: 'select',
      label: 'Decision',
      required: true,
      defaultValue: 'applied',
      options: Object.entries(LICENCE_STATES).map(([value, label]) => ({ value, label })),
      access: staffWrite,
      admin: { position: 'sidebar' },
    },
    {
      name: 'reason',
      type: 'textarea',
      maxLength: 500,
      access: staffWrite,
      admin: { position: 'sidebar', description: 'What the firm is told with the decision, on its account page. Needed to refuse, suspend or withdraw.' },
    },
    {
      name: 'despiteSanctions',
      type: 'checkbox',
      label: 'Grant despite a sanction list',
      defaultValue: false,
      access: staffOnly,
      admin: { position: 'sidebar', description: 'Only asked for when someone behind the firm, or its nation, is on one.' },
    },
    {
      name: 'holder',
      type: 'relationship',
      relationTo: 'users',
      label: 'Account',
      access: staffWrite,
      admin: { position: 'sidebar', description: 'Who holds the licence, and writes.' },
    },
    {
      name: 'writers',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      maxRows: 10,
      label: 'Also writing for it',
      access: staffWrite,
      admin: { position: 'sidebar', description: 'Other accounts that may write, or put up links, for the firm. Each sees only their own.' },
    },
    { name: 'staffNote', type: 'textarea', label: 'Note among staff', maxLength: 1000, access: staffOnly, admin: { position: 'sidebar', description: 'The firm never sees it.' } },
    {
      type: 'row',
      admin: { position: 'sidebar', condition: (data) => Boolean(data?.number) },
      fields: [
        { name: 'year', type: 'number', label: 'Licence year', access: { create: never, update: never }, admin: { readOnly: true, width: '50%' } },
        { name: 'number', type: 'number', label: 'Licence No.', access: { create: never, update: never }, admin: { readOnly: true, width: '50%' } },
      ],
    },
    {
      name: 'context',
      type: 'relationship',
      relationTo: 'contexts',
      label: 'Branch',
      access: { create: never, update: never },
      admin: { position: 'sidebar', readOnly: true, description: 'Found or opened when the licence is granted. Readers see it from its first article on.', condition: (data) => Boolean(data?.context) },
    },
    { name: 'grantedAt', type: 'date', access: { create: never, update: never }, admin: { hidden: true } },
    { name: 'decidedAt', type: 'date', access: { create: never, update: never }, admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.decidedAt) } },
    {
      name: 'decidedBy',
      type: 'relationship',
      relationTo: 'users',
      access: { create: never, read: isEditorOrAdminField, update: never },
      admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.decidedBy) },
    },
    // The holder's account while they have an application or a licence, and empty after: unique, so there's never a second.
    { name: 'openKey', type: 'text', unique: true, access: { create: never, read: isEditorOrAdminField, update: never }, admin: { hidden: true } },
  ],
  timestamps: true,
}
