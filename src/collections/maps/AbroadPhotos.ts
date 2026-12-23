import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
} from 'payload'

import { isEditorOrAdminField } from '../../access'
import { mayPictureAbroadFor, tryPictureAbroad } from '../../access/abroad'
import { isStaff } from '../../maps/cartography'
import { PHOTOS_MAX } from '../../maps/data'
import { abroadPhotoKey, abroadRowOf, isAbroadPhotoKind, type AbroadPhotoRow } from '../../maps/photos'
import { ABOUT_MAX } from '../../maps/standing'
import { SERVERS_OWN } from './shared'

/** Which town or nation a row is for is set once, when its first photos are. */
const once: FieldAccess = () => false

/** The key as kept, however it was sent: a nation's name in any case, with spaces or underscores (src/maps/photos.ts → abroadPhotoKey). */
const keyAsKept: CollectionBeforeValidateHook = ({ data, originalDoc }) => {
  if (!data) return data
  const kind = data.kind ?? originalDoc?.kind
  if (typeof data.key === 'string' && isAbroadPhotoKind(kind)) data.key = abroadPhotoKey(kind, data.key)
  return data
}

const refusal = (row: AbroadPhotoRow) =>
  new APIError(
    row.kind === 'town'
      ? 'A town’s photos are for its residents, cartographers of the world rank and staff.'
      : 'A nation’s photos are for the residents of its towns, cartographers of the world rank and staff.',
    403,
    null,
    true,
  )

/**
 * Who may, row by row: a row's town or nation is its own (set once, on its
 * first photos), and the person changing it must be one of its residents,
 * of the world rank, or staff (src/access/abroad.ts). The server's own
 * writes, with nobody signed in, pass.
 */
const onlyTheirOwn: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  if (!req.user || req.context[SERVERS_OWN]) return data
  const row = abroadRowOf(operation === 'create' ? data : originalDoc)
  if (!row) throw new APIError('Say which town or nation abroad the photos are of.', 400, null, true)
  if (!(await mayPictureAbroadFor(req, row))) throw refusal(row)
  return data
}

/** The same for taking a row away, which is how the last of its photos goes. */
const onlyTheirOwnGone: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (!req.user) return
  const doc = await req.payload.findByID({
    collection: 'abroad-photos',
    id,
    depth: 0,
    select: { kind: true, key: true, about: true },
    disableErrors: true,
    req,
  })
  const row = abroadRowOf(doc)
  if (row && !(await mayPictureAbroadFor(req, row))) throw refusal(row)
  // The mayor's words are kept with them, and aren't the residents' to take away.
  if (doc?.about && !isStaff(req.user)) throw new APIError('The town’s description is kept here too. Take the photos off instead.', 409, null, true)
}

/**
 * Photos of towns and nations abroad, which aren't in the database
 * otherwise: one row for each that has any, by its kind and its key (a
 * town's Towny id, which survives renames; a nation's name, the one thing
 * it's known by, kept in any case and with spaces or underscores alike).
 * A row is made with its first photos and taken away with its last. A
 * town's description, by its mayor, is kept in the same row, so its page
 * reads both at once; it's set by src/lib/describe.ts alone. The photos are set
 * from the town's or nation's page on Azania Maps, by its residents (as the
 * Rulercraft map lists them), cartographers of the world rank and staff;
 * shown at the head of that page. Nothing here is read from the world, and
 * the sync never touches it.
 */
export const AbroadPhotos: CollectionConfig = {
  slug: 'abroad-photos',
  labels: { singular: 'Town or nation abroad', plural: 'Towns and nations abroad' },
  admin: {
    useAsTitle: 'key',
    group: 'Azeegle Maps',
    defaultColumns: ['key', 'kind', 'photos', 'updatedAt'],
    description:
      'Photos of towns and nations abroad, set on their pages on Azeegle Maps by their residents, and towns’ descriptions, by their mayors. Only those with either are here.',
  },
  access: {
    read: () => true,
    // A cheap first word; which town or nation is the hooks' (onlyTheirOwn, onlyTheirOwnGone).
    create: tryPictureAbroad,
    update: tryPictureAbroad,
    delete: tryPictureAbroad,
  },
  // A change names its row; nobody changes many at once.
  disableBulkEdit: true,
  indexes: [{ fields: ['kind', 'key'], unique: true }],
  hooks: {
    beforeValidate: [keyAsKept],
    beforeChange: [onlyTheirOwn],
    beforeDelete: [onlyTheirOwnGone],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'kind',
          type: 'select',
          required: true,
          options: [
            { label: 'A town abroad', value: 'town' },
            { label: 'A nation abroad', value: 'nation' },
          ],
          access: { update: once },
          admin: { width: '30%' },
        },
        {
          name: 'key',
          type: 'text',
          required: true,
          access: { update: once },
          admin: {
            width: '70%',
            description: 'A town’s Towny id, or a nation’s name as the Rulercraft map spells it (any case; spaces or underscores).',
          },
        },
      ],
    },
    {
      // At the head of the town's or nation's page on Azania Maps; uploaded there by those who may set them (Media → access).
      name: 'photos',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      maxRows: PHOTOS_MAX,
      filterOptions: { mimeType: { contains: 'image' } },
      admin: {
        description: `Up to ${PHOTOS_MAX} photos, the first at the head of the page on Azeegle Maps. Images only.`,
      },
    },
    {
      name: 'about',
      type: 'textarea',
      label: 'Description',
      maxLength: ABOUT_MAX,
      // From the map, by the town's mayor, through src/lib/describe.ts.
      access: { create: isEditorOrAdminField, update: isEditorOrAdminField },
      admin: { condition: (data) => data?.kind !== 'nation', description: 'A few lines about the town, written by its mayor on its page. Clear it to take it off.' },
    },
    {
      name: 'aboutBy',
      type: 'relationship',
      relationTo: 'users',
      label: 'Described by',
      access: { create: () => false, read: isEditorOrAdminField, update: () => false },
      admin: { readOnly: true, position: 'sidebar', description: 'Whose account wrote the description last. Users → Kept from the map stops them writing more.' },
    },
  ],
}
