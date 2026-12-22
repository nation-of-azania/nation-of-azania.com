import { revalidatePath } from 'next/cache'
import { APIError, type GlobalAfterChangeHook, type GlobalBeforeOperationHook, type GlobalConfig } from 'payload'

import { hasRole, isAdmin } from '../access'
import { pictureNation } from '../access/maps'
import { PHOTOS_MAX, photoIdsOf } from '../maps/data'
import { beyondPhotos } from '../maps/photos'
import { OFFICIAL } from '../maps/statements'
import { options, STANCES } from '../maps/registry'

/**
 * Which Towny towns are Azania's (src/lib/towns.ts). The nation's Towny name
 * is a setting rather than code because it can change (it was "Canada"
 * before it became "Azania"), and some towns count before they join. The
 * sync reads this, the Rulercraft map's marker file, and keeps the Towns
 * collection and the daily census; when Towny renames the nation, the sync
 * renames it here too.
 */
/**
 * A person's change to the diplomacy or the nation's photos shows on the
 * map at once rather than when its cached pages next regenerate. The
 * sync's own writes (when it last read the map) touch neither and refresh
 * nothing.
 */
const refreshMaps: GlobalAfterChangeHook = ({ doc, previousDoc, req }) => {
  if (!req.user) return doc
  const shown = (value: unknown) =>
    JSON.stringify({
      relations: (value as { relations?: unknown })?.relations ?? [],
      photos: photoIdsOf(value as Parameters<typeof photoIdsOf>[0]),
    })
  if (shown(doc) === shown(previousDoc)) return doc
  try {
    revalidatePath('/(frontend)/maps', 'layout')
  } catch {
    // Outside a request Next can refresh from (a script, a migration): the pages catch up within a minute.
  }
  return doc
}

/**
 * Staff and cartographers of the nation rank may set Azania's photos from
 * the map (src/access/maps.ts → pictureNation); the rest of the settings
 * stay with the admins. A change from anyone else that sets more than the
 * photos is refused whole, before anything is read or written. The server's
 * own writes (the sync, the watch, the diplomacy route) override access,
 * and pass.
 */
const onlyAdminsSetMore: GlobalBeforeOperationHook = ({ args, operation, overrideAccess, req }) => {
  if (operation !== 'update' || overrideAccess || hasRole(req.user, 'admin')) return args
  if (beyondPhotos(args?.data).length) {
    throw new APIError('Only admins change Azeegle Maps’ settings; from the map, the nation’s photos alone.', 403, null, true)
  }
  return args
}

/** Names picked from the Rulercraft map rather than typed (src/components/admin/WorldNameField.tsx). */
const NATION_PICKER = { path: '/components/admin/WorldNameField#WorldNameField', clientProps: { of: 'nations' } }
const TOWN_PICKER = { path: '/components/admin/WorldNameField#WorldNameField', clientProps: { of: 'towns' } }

export const AzaniaMaps: GlobalConfig = {
  slug: 'azania-maps',
  label: 'Azeegle Maps',
  admin: {
    group: 'Settings',
    description:
      'Which towns on the Rulercraft map are Azania’s. The map is read every ten minutes or so, and once a day for the census.',
  },
  access: {
    read: isAdmin,
    // Admins; and, for the nation's photos alone (onlyAdminsSetMore), staff and cartographers of the nation rank.
    update: pictureNation,
  },
  hooks: { beforeOperation: [onlyAdminsSetMore], afterChange: [refreshMaps] },
  fields: [
    {
      name: 'nations',
      type: 'array',
      label: 'Towny nations',
      labels: { singular: 'Nation', plural: 'Nations' },
      admin: {
        description:
          'Every town in these Towny nations counts as Azanian. When the nation is renamed in game, the next reading of the map follows the new name by itself (and says so under Result).',
      },
      fields: [{ name: 'name', type: 'text', required: true, admin: { components: { Field: NATION_PICKER } } }],
    },
    {
      name: 'towns',
      type: 'array',
      label: 'Also these towns',
      labels: { singular: 'Town', plural: 'Towns' },
      admin: {
        description:
          'Towns that count as Azanian whatever their nation, such as towns that haven’t joined yet.',
      },
      fields: [{ name: 'name', type: 'text', required: true, admin: { components: { Field: TOWN_PICKER } } }],
    },
    {
      name: 'relations',
      type: 'array',
      label: 'Diplomacy',
      labels: { singular: 'Relation', plural: 'Relations' },
      admin: {
        description:
          'Where Azania stands with other nations, for the map’s diplomacy layer, which anyone can see, and the siege alerts for allies (Settings → Discord). Nations not named here are neutral. Admins and diplomats (Users → Azeegle Maps) can also set these from a nation’s panel on Azeegle Maps.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'nation', type: 'text', required: true, admin: { width: '40%', components: { Field: NATION_PICKER } } },
            {
              name: 'stance',
              type: 'select',
              required: true,
              defaultValue: 'friendly',
              options: options(STANCES),
              admin: { width: '25%' },
            },
            {
              name: 'note',
              type: 'text',
              maxLength: 140,
              admin: { width: '35%', description: 'A line for readers, e.g. "Treaty of Oasis, October 2026".' },
            },
          ],
        },
        {
          // The Government's own word on it, linked wherever the stance is shown (src/lib/maps.ts → statementsOf).
          name: 'statement',
          type: 'relationship',
          relationTo: 'articles',
          label: 'Official statement',
          filterOptions: OFFICIAL,
          admin: { description: 'The Gazette article that declares or explains it. Readers find it beside the stance.' },
        },
      ],
    },
    {
      name: 'alliances',
      type: 'array',
      label: 'Alliances between other nations',
      labels: { singular: 'Alliance', plural: 'Alliances' },
      admin: {
        description:
          'Alliances the Rulercraft map doesn’t show, for the war view: SiegeWar lets an ally’s soldiers fight for either side of a siege. Azania’s own allies are set under Diplomacy above. The battle tracker also learns alliances by itself, from players who fight for another nation’s side; list one here to have it known before a battle shows it.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'a', label: 'Nation', type: 'text', required: true, admin: { width: '30%', components: { Field: NATION_PICKER } } },
            { name: 'b', label: 'Allied with', type: 'text', required: true, admin: { width: '30%', components: { Field: NATION_PICKER } } },
            { name: 'note', type: 'text', maxLength: 140, admin: { width: '40%', description: 'Where it’s known from, e.g. "announced on their Discord, 30 October".' } },
          ],
        },
      ],
    },
    {
      // At the head of the map's front, "Azania at a glance"; uploaded there by staff and cartographers of the nation rank (Media → access).
      name: 'photos',
      label: 'Photos of Azania',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      maxRows: PHOTOS_MAX,
      filterOptions: { mimeType: { contains: 'image' } },
      admin: {
        description: `Up to ${PHOTOS_MAX} photos, the first at the head of Azeegle Maps’ front page. Images only. Staff and cartographers of the nation rank also set them from the map.`,
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'syncedAt',
          type: 'date',
          label: 'Last checked',
          admin: { readOnly: true, width: '40%', date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'syncNote',
          type: 'text',
          label: 'Result',
          admin: { readOnly: true, width: '60%' },
        },
      ],
    },
    {
      // The sieges on the map as the siege alerts last saw them, and when (src/lib/siegeAlerts.ts).
      name: 'siegeWatch',
      type: 'json',
      admin: { hidden: true },
    },
  ],
}
