import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
} from 'payload'

import { mayPictureAbroadFor, tryPictureAbroad } from '../../access/abroad'
import { PHOTOS_MAX } from '../../maps/data'
import { abroadPhotoKey, abroadRowOf, isAbroadPhotoKind, type AbroadPhotoRow } from '../../maps/photos'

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
  if (!req.user) return data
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
    select: { kind: true, key: true },
    disableErrors: true,
    req,
  })
  const row = abroadRowOf(doc)
  if (row && !(await mayPictureAbroadFor(req, row))) throw refusal(row)
}

/**
 * Photos of towns and nations abroad, which aren't in the database
 * otherwise: one row for each that has any, by its kind and its key (a
 * town's Towny id, which survives renames; a nation's name, the one thing
 * it's known by, kept in any case and with spaces or underscores alike).
 * A row is made with its first photos and taken away with its last. Set
 * from the town's or nation's page on Azania Maps, by its residents (as the
 * Rulercraft map lists them), cartographers of the world rank and staff;
 * shown at the head of that page. Nothing here is read from the world, and
 * the sync never touches it.
 */
export const AbroadPhotos: CollectionConfig = {
  slug: 'abroad-photos',
  labels: { singular: 'Photos abroad', plural: 'Photos abroad' },
  admin: {
    useAsTitle: 'key',
    group: 'Azeegle Maps',
    defaultColumns: ['key', 'kind', 'photos', 'updatedAt'],
    description:
      'Photos of towns and nations abroad, set on their pages on Azeegle Maps by their residents, cartographers of the world rank and staff. Only those with photos are here.',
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
      required: true,
      minRows: 1,
      maxRows: PHOTOS_MAX,
      filterOptions: { mimeType: { contains: 'image' } },
      admin: {
        description: `Up to ${PHOTOS_MAX} photos, the first at the head of the page on Azeegle Maps. Images only. To take them all away, delete the row.`,
      },
    },
  ],
}
