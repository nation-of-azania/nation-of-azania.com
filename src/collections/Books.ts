import type { CollectionAfterChangeHook, CollectionBeforeDeleteHook, CollectionConfig, Field } from 'payload'

import { hasRole, isAdmin, type Role } from '../access'
import { AWNINGS, SIGNS } from '../business/rules'
import { remakeBooks } from '../lib/remakeBooks'
import { BLURB_MAX, BOOK_LEAST, BOOK_MOST, BOOK_STATES, readStops, TITLE_MAX, type BookState } from '../pass/books'

/**
 * The stamp books companies put together for Azeegle Pass
 * (src/pass/books.ts), and which books are in whose pass. Keepers write
 * theirs at the desk (src/lib/companyBooks.ts), which knows the rules; here,
 * in the admin and over the API, only admins do.
 */

const options = <T extends string>(labels: Record<T, string>) => (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ label, value }))

const follow: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  remakeBooks([...readStops(doc.places), ...readStops(previousDoc?.places), doc.start, previousDoc?.start])
  return doc
}

/** Whoever filled it keeps its seal; the unfinished ones, which nobody can fill any more, go with it. */
const takeBack: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({ collection: 'held-books', where: { and: [{ key: { equals: `book-${id}` } }, { sealedOn: { exists: false } }] }, depth: 0, req })
}

export const CompanyBooks: CollectionConfig = {
  slug: 'company-books',
  typescript: { interface: 'CompanyBook' },
  labels: { singular: 'Stamp book', plural: 'Stamp books' },
  admin: {
    useAsTitle: 'name',
    group: 'Azeegle Business',
    hidden: ({ user }) => !hasRole(user as { role?: Role | null }, 'admin'),
    defaultColumns: ['name', 'company', 'state'],
    description: 'Tours that companies put together for Azeegle Pass. They write their own at /business/desk. To take one away, set it to “Taken down”: then nobody sees it, not even those who have it.',
  },
  // Pages read them past this, with the ones that are down left out.
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  hooks: {
    afterChange: [follow],
    beforeDelete: [takeBack],
    afterDelete: [
      ({ doc }) => {
        remakeBooks([...readStops(doc.places), doc.start])
        return doc
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', label: 'Title', required: true, maxLength: TITLE_MAX },
    { name: 'company', type: 'relationship', relationTo: 'companies', required: true, index: true },
    { name: 'state', type: 'select', required: true, defaultValue: 'out', options: options({ out: 'Given out', withdrawn: 'Withdrawn', down: 'Taken down' } satisfies Record<(typeof BOOK_STATES)[number], string>) as { label: string; value: BookState }[], admin: { position: 'sidebar' } },
    { name: 'blurb', type: 'textarea', maxLength: BLURB_MAX },
    {
      type: 'row',
      fields: [
        { name: 'awning', type: 'select', label: 'Cover', required: true, defaultValue: 'sea', options: options(AWNINGS), admin: { width: '50%' } },
        { name: 'sign', type: 'select', label: 'On the cover', required: true, defaultValue: 'sun', options: options(SIGNS), admin: { width: '50%' } },
      ],
    },
    { name: 'start', type: 'relationship', relationTo: 'places', label: 'Picked up at', admin: { description: 'One of its places, or one of the company’s own.' } },
    {
      name: 'places',
      type: 'json',
      required: true,
      validate: (value: unknown) => {
        const stops = readStops(value)
        return (Array.isArray(value) && value.length === stops.length && stops.length >= BOOK_LEAST && stops.length <= BOOK_MOST) || `${BOOK_LEAST} to ${BOOK_MOST} places, by their numbers on the map, each once: [12, 7, 30].`
      },
      admin: { description: 'Its places in order, by their numbers on the map.' },
    },
  ] satisfies Field[],
  timestamps: true,
}

/**
 * The books in the passes: one a book an account, written by the server only
 * (src/lib/books.ts). Their holder alone reads them here, as with stamps.
 */
export const HeldBooks: CollectionConfig = {
  slug: 'held-books',
  admin: { hidden: true },
  access: {
    read: ({ req }) => (req.user ? { holder: { equals: req.user.id } } : false),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  indexes: [{ fields: ['holder', 'key'], unique: true }],
  fields: [
    // Nobody: a sealed book that was put down, kept for its number alone (src/lib/books.ts → letGo).
    { name: 'holder', type: 'relationship', relationTo: 'users', index: true },
    { name: 'key', type: 'text', required: true, index: true },
    { name: 'name', type: 'text', required: true },
    { name: 'on', type: 'text', required: true },
    { name: 'sealedOn', type: 'text' },
    { name: 'number', type: 'number' },
  ],
  timestamps: false,
}
