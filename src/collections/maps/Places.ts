import type { CollectionConfig } from 'payload'

import { isEditorOrAdmin, isEditorOrAdminField } from '../../access'
import { createMapFeature, editMapFeature, photographPlace, readMapFeature, removeMapFeature } from '../../access/maps'
import { ITEM_MAX, readWares, WARES_MAX } from '../../business/rules'
import { isPoint, type Point } from '../../maps/geo'
import { AREA_COLOURS } from '../../maps/palette'
import { options, PLACE_CATEGORIES } from '../../maps/registry'
import { PHOTOS_MAX } from '../../maps/data'
import { authorshipFields, companyLinked, emptyOldTrash, pathField, pathPoints, placeOnMap, pointField, pointOf, showsAtCompany, standingFields, townField, wholePaths } from './shared'

/**
 * Named places on Azania Maps: a pin with a category (café, town hall, port…)
 * and, for buildings, an optional outline. Drawn on /maps by the town's
 * mayors, cartographers and staff; anyone can look.
 */
export const Places: CollectionConfig = {
  slug: 'places',
  labels: { singular: 'Place', plural: 'Places' },
  admin: {
    useAsTitle: 'name',
    group: 'Azeegle Maps',
    defaultColumns: ['name', 'category', 'town', 'updatedAt'],
    description: 'Drawn on Azeegle Maps (/maps) by mayors and cartographers.',
  },
  access: {
    read: readMapFeature,
    // Past saves, those undone among them: staff.
    readVersions: isEditorOrAdmin,
    create: createMapFeature,
    update: editMapFeature,
    delete: removeMapFeature,
  },
  // Taken away is kept a month, and can be put back (src/maps/standing.ts → TRASH_DAYS).
  trash: true,
  versions: { maxPerDoc: 25 },
  hooks: {
    beforeValidate: [wholePaths('outline')],
    beforeChange: [
      placeOnMap((doc) => {
        const pin = pointOf(doc.point)
        const outline = Array.isArray(doc.outline) && doc.outline.every(isPoint) ? (doc.outline as Point[]) : []
        // The outline closes on itself; sample the closing edge too.
        return [...(pin ? [pin] : []), ...pathPoints(outline.length > 2 ? [...outline, outline[0]] : outline)]
      }),
      wholePaths('outline'),
      companyLinked,
    ],
    afterChange: [emptyOldTrash, showsAtCompany],
  },
  fields: [
    { name: 'name', type: 'text', required: true, maxLength: 80 },
    {
      name: 'category',
      type: 'select',
      required: true,
      defaultValue: 'landmark',
      options: options(PLACE_CATEGORIES),
    },
    {
      name: 'description',
      type: 'textarea',
      maxLength: 600,
      admin: { description: 'A line or two: what it is, who runs it, when it’s open.' },
    },
    {
      // Not finished yet: said wherever the place shows (src/maps/works.ts); its owner may say so too (./shared.ts → OWNERS_WORDS).
      name: 'underConstruction',
      type: 'checkbox',
      label: 'Under construction',
      defaultValue: false,
      admin: { description: 'Still being built. The map says so until this is taken off again.' },
    },
    {
      // Photos of the place, shown on its panel on Azania Maps; uploaded there by whoever may draw it (Media → access).
      name: 'photos',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      maxRows: PHOTOS_MAX,
      access: { create: photographPlace, update: photographPlace },
      filterOptions: { mimeType: { contains: 'image' } },
      admin: { description: `Up to ${PHOTOS_MAX} photos, the first shown first. Images only.` },
    },
    {
      name: 'hours',
      type: 'text',
      maxLength: 120,
      admin: { description: 'When it’s open, in a few words: “Most evenings”, “When the flag is up”.' },
    },
    {
      // Whose it is: a player who lives in the town, or one from elsewhere, by its mayor's word (src/lib/ownership.ts). It says nothing of the plot in the game.
      name: 'owner',
      type: 'text',
      maxLength: 17,
      access: { create: isEditorOrAdminField, update: isEditorOrAdminField },
      admin: { position: 'sidebar', description: 'The player who runs it. They may write its name, description and hours.' },
    },
    {
      name: 'ownerOutside',
      type: 'checkbox',
      label: 'The owner lives elsewhere',
      defaultValue: false,
      access: { create: isEditorOrAdminField, update: isEditorOrAdminField },
      admin: { position: 'sidebar', description: 'An embassy, say: it stays theirs though they don’t live in the town. Without it, an owner who doesn’t is shown as the former one.' },
    },
    {
      name: 'ownerAsked',
      type: 'text',
      maxLength: 17,
      access: { create: () => false, update: isEditorOrAdminField },
      admin: { position: 'sidebar', description: 'A resident who says it’s theirs, until the mayor answers.' },
    },
    {
      // The company the resident above says it belongs to; empty when they mean themselves.
      name: 'companyAsked',
      type: 'relationship',
      relationTo: 'companies',
      access: { create: () => false, update: isEditorOrAdminField },
      admin: { position: 'sidebar', description: 'The company they say owns it, if it isn’t themselves.', condition: (data) => Boolean(data?.ownerAsked) },
    },
    {
      // What's sold here, made up or in a chest shop (src/business/rules.ts → Ware): the map's search finds it by them.
      name: 'wares',
      type: 'json',
      validate: (value: unknown) => readWares(value) !== null || `Up to ${WARES_MAX} items, of up to ${ITEM_MAX} characters.`,
      admin: { description: 'What’s sold here: [{ "item": "Bread", "chest": true }, …]; chest when a chest shop sells it in the game.' },
    },
    {
      // Whose shop it is, among the companies of Azeegle Business; set by whoever keeps the company (./shared.ts → companyLinked).
      name: 'company',
      type: 'relationship',
      relationTo: 'companies',
      index: true,
      admin: { position: 'sidebar', description: 'The company it belongs to.' },
    },
    {
      // The town's word that the company above owns the place, in a player's stead: whoever keeps it writes the place's words (src/lib/ownership.ts).
      name: 'companyOwns',
      type: 'checkbox',
      label: 'That company owns it',
      defaultValue: false,
      access: { create: isEditorOrAdminField, update: isEditorOrAdminField },
      admin: { position: 'sidebar', description: 'Then no player is its owner, and whoever keeps the company may write its name, description and hours.' },
    },
    pointField({ name: 'point', label: 'Pin', required: true, height: true, description: 'Where the pin stands, in blocks.' }),
    pathField({
      name: 'outline',
      min: 3,
      description: 'Optional: the building’s footprint, [[x, z], …] in blocks.',
    }),
    {
      // The outline's colour on the map, when its category's doesn't show well on the ground there.
      name: 'areaColour',
      type: 'select',
      label: 'Area colour',
      options: Object.entries(AREA_COLOURS).map(([value, { label }]) => ({ label, value })),
      admin: { description: 'The outline’s colour on the map. Empty: the category’s colour.' },
    },
    townField,
    ...authorshipFields,
    ...standingFields,
  ],
}
