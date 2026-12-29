import type { CollectionConfig } from 'payload'

import { PLACE_CATEGORIES, type PlaceCategory } from '../maps/registry'

/**
 * Azeegle Pass's stamps (src/pass/pass.ts): one a place an account, written
 * by the server only (src/lib/pass.ts). Their holder alone may read them
 * here, admins included in "nobody else": a pass that's shown is read by its
 * page. No timestamps, since those would say when they stood there.
 */
export const Stamps: CollectionConfig = {
  slug: 'stamps',
  admin: { hidden: true },
  access: {
    read: ({ req }) => (req.user ? { holder: { equals: req.user.id } } : false),
    create: () => false,
    update: () => false,
    delete: ({ req }) => (req.user ? { holder: { equals: req.user.id } } : false),
  },
  indexes: [{ fields: ['holder', 'place'], unique: true }],
  fields: [
    { name: 'holder', type: 'relationship', relationTo: 'users', index: true },
    // Lets go of a place that's deleted for good; the stamp stays as it was printed.
    { name: 'place', type: 'relationship', relationTo: 'places', index: true },
    { name: 'name', type: 'text', required: true },
    { name: 'category', type: 'select', required: true, options: Object.entries(PLACE_CATEGORIES).map(([value, { label }]) => ({ value: value as PlaceCategory, label })) },
    { name: 'town', type: 'text' },
    { name: 'on', type: 'text', required: true },
    { name: 'first', type: 'checkbox', defaultValue: false },
  ],
  timestamps: false,
}
