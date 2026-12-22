import type { CollectionBeforeDeleteHook, CollectionConfig, FieldAccess } from 'payload'

import { isAdmin } from '../../access'
import { describeTown, editTown, photographTown } from '../../access/maps'
import { PHOTOS_MAX } from '../../maps/data'
import { options, TOWN_KINDS } from '../../maps/registry'

/** Copied from the Rulercraft map by the sync (src/lib/towns.ts); nobody edits it by hand. */
const synced: FieldAccess = () => false

/** A deleted town takes its census with it; its places, roads and events stay, unassigned. */
const dropCensus: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({ collection: 'town-census', where: { town: { equals: id } }, req })
}

/**
 * Azania's towns, as Towny has them on the Rulercraft map. The sync creates
 * and updates them, keyed on Towny's own town id so a rename keeps the town's
 * history, places and mayors. A town that leaves the nation or falls stays
 * here, marked, rather than taking its places with it. Two things are
 * written for a town on Azania Maps, each by its own people: its photos,
 * by whoever may draw in it, and its description, by its mayors (and
 * staff, for both). The rest is the map's, and the sync never touches
 * those two.
 */
export const Towns: CollectionConfig = {
  slug: 'towns',
  labels: { singular: 'Town', plural: 'Towns' },
  admin: {
    useAsTitle: 'name',
    group: 'Azeegle Maps',
    defaultColumns: ['name', 'kind', 'azanian', 'nation', 'ruler', 'residentCount', 'chunks'],
    description:
      'Read from the Rulercraft map. Which towns count as Azanian is set under Settings → Azeegle Maps.',
  },
  access: {
    read: () => true,
    create: () => false,
    // Whoever may draw in the town; what each may change is said on the fields: photos, the description, nothing synced.
    update: editTown,
    delete: isAdmin,
  },
  hooks: { beforeDelete: [dropCensus] },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, access: { update: synced }, admin: { readOnly: true, width: '50%' } },
        {
          name: 'slug',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          access: { update: synced },
          admin: { readOnly: true, width: '50%', description: 'Its address on Azeegle Maps: /maps/town/<slug>.' },
        },
      ],
    },
    {
      name: 'about',
      type: 'textarea',
      // Its mayors' and staff's alone, though more may change the town's photos.
      access: { update: describeTown },
      admin: { description: 'A few lines about the town, written by its mayor. Shown on its page on Azeegle Maps.' },
      validate: (value: null | string | undefined) =>
        !value || value.length <= 600 || 'At most 600 characters.',
    },
    {
      // At the head of its page on Azania Maps; uploaded there by whoever may draw in the town (Media → access).
      name: 'photos',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      maxRows: PHOTOS_MAX,
      filterOptions: { mimeType: { contains: 'image' } },
      access: { update: photographTown },
      admin: {
        description: `Up to ${PHOTOS_MAX} photos, the first at the head of the town’s page on Azeegle Maps. Images only. Set there by its mayors, its residents who draw, and cartographers.`,
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'azanian',
          type: 'checkbox',
          label: 'Azanian',
          access: { update: synced },
          admin: { readOnly: true, width: '33%', description: 'By its nation, or listed in the settings.' },
        },
        {
          name: 'present',
          type: 'checkbox',
          label: 'On the map',
          defaultValue: true,
          access: { update: synced },
          admin: { readOnly: true, width: '33%', description: 'Off once the town is gone from Towny.' },
        },
        {
          name: 'syncedAt',
          type: 'date',
          label: 'Last read',
          access: { update: synced },
          admin: { readOnly: true, width: '33%', date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
    {
      // Sites the server runs (resource sites, treasure ships) are Towny
      // towns too, held by whichever nation took them last.
      type: 'row',
      fields: [
        {
          name: 'kind',
          type: 'select',
          defaultValue: 'town',
          options: options(TOWN_KINDS),
          access: { update: synced },
          admin: {
            readOnly: true,
            width: '33%',
            description: 'A players’ town, or a site the server runs (its ruler is a bot, Ruler1, Ruler2, …).',
          },
        },
        {
          name: 'income',
          type: 'number',
          label: 'Income a day ($)',
          access: { update: synced },
          admin: { readOnly: true, width: '33%', condition: (data) => Boolean(data?.kind) && data.kind !== 'town' },
        },
        {
          name: 'resource',
          type: 'text',
          access: { update: synced },
          admin: { readOnly: true, width: '33%', condition: (data) => data?.kind === 'quarry' },
        },
      ],
    },
    {
      name: 'siteNote',
      type: 'textarea',
      label: 'The site’s terms',
      access: { update: synced },
      admin: {
        readOnly: true,
        description: 'What the map says about the site: what it pays and how it is taken.',
        condition: (data) => Boolean(data?.kind) && data.kind !== 'town',
      },
    },
    {
      type: 'collapsible',
      label: 'As Towny has it',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'townyId',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          access: { update: synced },
          admin: { readOnly: true, description: 'Towny’s id for the town; survives renames.' },
        },
        {
          type: 'row',
          fields: [
            { name: 'nation', type: 'text', access: { update: synced }, admin: { readOnly: true, width: '33%' } },
            { name: 'ruler', type: 'text', access: { update: synced }, admin: { readOnly: true, width: '33%' } },
            { name: 'founded', type: 'text', access: { update: synced }, admin: { readOnly: true, width: '33%' } },
          ],
        },
        {
          name: 'publicSpawn',
          type: 'checkbox',
          label: 'Public spawn',
          access: { update: synced },
          admin: {
            readOnly: true,
            description: 'Towny’s "Public Teleport": whether any player may /t spawn here.',
          },
        },
        {
          type: 'row',
          fields: [
            { name: 'culture', type: 'text', access: { update: synced }, admin: { readOnly: true, width: '25%' } },
            { name: 'religion', type: 'text', access: { update: synced }, admin: { readOnly: true, width: '25%' } },
            {
              name: 'residentCount',
              type: 'number',
              label: 'Residents',
              access: { update: synced },
              admin: { readOnly: true, width: '25%' },
            },
            {
              name: 'chunks',
              type: 'number',
              label: 'Claimed chunks',
              access: { update: synced },
              admin: { readOnly: true, width: '25%' },
            },
          ],
        },
        {
          name: 'residents',
          type: 'json',
          access: { update: synced },
          admin: { readOnly: true, description: 'Minecraft names, as the map lists them.' },
        },
        {
          name: 'home',
          type: 'group',
          admin: { description: 'The town’s home block.' },
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'x', type: 'number', access: { update: synced }, admin: { readOnly: true, width: '33%' } },
                { name: 'y', type: 'number', access: { update: synced }, admin: { readOnly: true, width: '33%' } },
                { name: 'z', type: 'number', access: { update: synced }, admin: { readOnly: true, width: '33%' } },
              ],
            },
          ],
        },
        {
          name: 'claims',
          type: 'json',
          access: { update: synced },
          admin: { readOnly: true, description: 'Claim outlines in blocks: [{ x: [...], z: [...] }, ...].' },
        },
        {
          name: 'outposts',
          type: 'json',
          access: { update: synced },
          admin: {
            readOnly: true,
            description: 'The outposts’ spawns, as the map marks them: [{ at: [x, z], name }, ...]; name is null when Towny’s number is all it has.',
          },
        },
      ],
    },
  ],
}
