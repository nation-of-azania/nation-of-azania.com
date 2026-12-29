import { revalidatePath } from 'next/cache'
import type { CollectionConfig } from 'payload'

import { hasRole, isAdmin } from '../../access'
import { PEN_MAX, REPLY_MAX, REVIEW_MAX, STARS_MAX } from '../../maps/reviews'
import { placeHref } from '../../maps/url'

/** A place's page carries its reviews: made again when one of them changes. */
function remakePlace(place: unknown): void {
  const id = typeof place === 'number' ? place : (place as { id?: number } | null)?.id
  if (!id) return
  try {
    revalidatePath(placeHref(id))
  } catch {
    // Outside a request Next can refresh from (a script, the seed): the page catches up when next made.
  }
}

const servers = { create: () => false, update: () => false }

/**
 * Reviews of places on Azeegle Maps (src/maps/reviews.ts), one a player a
 * place, written by the server only (src/lib/reviews.ts). A row begins as a
 * check-in, without stars. Admins alone may read them here, since a row says
 * who really wrote the review; a place's page carries the rest.
 */
export const Reviews: CollectionConfig = {
  slug: 'reviews',
  labels: { singular: 'Review', plural: 'Reviews' },
  admin: {
    group: 'Azeegle Maps',
    useAsTitle: 'pen',
    hidden: ({ user }) => !hasRole(user as never, 'admin'),
    defaultColumns: ['place', 'stars', 'words', 'pen', 'player', 'hidden'],
    description: 'What players say of places. Only admins see who wrote what. To take one down, tick “Taken down” (or “Answer taken down” for the place’s answer); to stop someone writing more, tick “Kept from the map” on their account.',
  },
  access: { read: isAdmin, create: () => false, update: isAdmin, delete: isAdmin },
  defaultSort: '-writtenAt',
  indexes: [{ fields: ['place', 'author'], unique: true }],
  hooks: {
    afterChange: [
      ({ doc, previousDoc }) => {
        if (doc.stars || previousDoc?.stars) remakePlace(doc.place)
        return doc
      },
    ],
    afterDelete: [
      ({ doc }) => {
        if (doc.stars) remakePlace(doc.place)
        return doc
      },
    ],
  },
  fields: [
    {
      name: 'hidden',
      type: 'checkbox',
      label: 'Taken down',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Nobody sees it any more, and its writer can’t change it or write another here.' },
    },
    {
      name: 'replyHidden',
      type: 'checkbox',
      label: 'Answer taken down',
      defaultValue: false,
      admin: { position: 'sidebar', condition: (data) => Boolean(data?.reply), description: 'The place’s answer to this review: nobody sees it any more, and it can’t be written again.' },
    },
    // Neither is required: the database lets go of them when a place or an account is deleted for good.
    { name: 'place', type: 'relationship', relationTo: 'places', index: true, access: servers, admin: { readOnly: true } },
    { name: 'stars', type: 'number', min: 1, max: STARS_MAX, access: servers, admin: { readOnly: true, description: 'As given. Azeegle’s own places show five all the same. Empty: checked in, nothing written yet.' } },
    { name: 'words', type: 'textarea', maxLength: REVIEW_MAX, access: servers, admin: { readOnly: true } },
    { name: 'pen', type: 'text', label: 'Signed', maxLength: PEN_MAX, access: servers, admin: { readOnly: true, description: 'The name they chose. Empty: “A visitor”.' } },
    { name: 'reply', type: 'textarea', label: 'The place’s answer', maxLength: REPLY_MAX, access: servers, admin: { readOnly: true } },
    { name: 'repliedAt', type: 'date', label: 'Answered', access: servers, admin: { readOnly: true, position: 'sidebar', condition: (data) => Boolean(data?.reply) } },
    { name: 'repliedBy', type: 'relationship', relationTo: 'users', label: 'Answered by', access: servers, admin: { readOnly: true, position: 'sidebar', condition: (data) => Boolean(data?.reply) } },
    { name: 'player', type: 'text', label: 'Really written by', access: servers, admin: { readOnly: true, position: 'sidebar', description: 'The player who checked in. Readers never see it.' } },
    { name: 'author', type: 'relationship', relationTo: 'users', label: 'Their account', index: true, access: servers, admin: { readOnly: true, position: 'sidebar' } },
    { name: 'visitUntil', type: 'date', label: 'Check-in good until', index: true, access: servers, admin: { readOnly: true, position: 'sidebar' } },
    { name: 'writtenAt', type: 'date', access: servers, admin: { readOnly: true, position: 'sidebar', description: 'Readers see the month.' } },
  ],
  timestamps: true,
}
