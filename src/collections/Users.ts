import { revalidatePath } from 'next/cache'
import { ValidationError, type CollectionAfterChangeHook, type CollectionAfterDeleteHook, type CollectionBeforeChangeHook, type CollectionBeforeDeleteHook, type CollectionConfig } from 'payload'

import { hasRole, isAdmin, isAdminField, livesInAzania } from '../access'
import { CLEARANCES, isOwnClearance } from '../access/govsec'
import { canUseAdmin, getScope, isClosedToOutsiders, LEVEL_LABELS, LEVELS } from '../access/scope'
import { bedrockNameField, minecraftNameField } from '../fields/minecraftName'
import { letGo } from '../lib/books'
import { CARTOGRAPHY, CARTOGRAPHY_LABELS, playerNames } from '../maps/cartography'
import type { User } from '../payload-types'
import { BY_SERVER } from './Profiles'

/**
 * Byline profiles take their name and Java name from the owner when
 * created. When the owner's Java name changes, is cleared, or is given
 * after there was none, profiles still showing the old one (as name or head)
 * follow it; anything set differently by hand stays.
 */
const followMinecraftName: CollectionAfterChangeHook = async ({ doc, operation, previousDoc, req }) => {
  const before = previousDoc?.minecraftName || null
  const after = doc.minecraftName || null
  if (operation === 'create' || before === after) return doc
  const { docs } = await req.payload.find({
    collection: 'profiles',
    where: { owner: { equals: doc.id } },
    limit: 0,
    depth: 0,
    req,
  })
  for (const profile of docs) {
    const data = {
      ...((profile.minecraftName || null) === before ? { minecraftName: after } : {}),
      ...(before && after && profile.name === before ? { name: after } : {}),
    }
    if (Object.keys(data).length) {
      await req.payload.update({ collection: 'profiles', id: profile.id, data, depth: 0, req, context: { [BY_SERVER]: true } })
    }
  }
  return doc
}

/** An account's Azeegle Pass goes with it: nobody else may read it (./Stamps.ts). */
const takePass: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({ collection: 'stamps', where: { holder: { equals: id } }, depth: 0, req })
  await letGo(req, Number(id))
}

/** A pass that's shown is a page kept for a day under its player's name: made again when it's hidden, its player changes or its account goes. */
function remakeShownPasses(): void {
  try {
    revalidatePath('/(frontend)/pass/[player]', 'page')
  } catch {
    // Outside a request Next can refresh from (a script, the seed): the page catches up when next made.
  }
}
const followShownPass: CollectionAfterChangeHook = ({ doc, previousDoc, operation }) => {
  const changed = (['passShown', 'minecraftName', 'bedrockName'] as const).some((key) => (doc[key] || null) !== (previousDoc?.[key] || null))
  if (operation === 'update' && changed && (doc.passShown || previousDoc?.passShown)) remakeShownPasses()
  return doc
}
const takeShownPass: CollectionAfterDeleteHook = ({ doc }) => {
  if (doc.passShown) remakeShownPasses()
}

/** Once there's a player on an account, whoever put it there, nothing waits to be confirmed (src/lib/claims.ts). */
const claimSettled: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const { minecraftName, bedrockName } = { ...originalDoc, ...data } as User
  return minecraftName || bedrockName ? { ...data, claim: null, claimCode: null } : data
}

const idOf = (value: unknown): number | undefined =>
  typeof value === 'number' ? value : (value as { id?: number } | null | undefined)?.id

/**
 * The Gazette and the Times are written by Azania's own people, but for the
 * columns open to invited guests. A grant to someone from outside would do
 * nothing there (src/access/scope.ts), so the admin giving it is told, once:
 * when a grant is new, or the account's access level changes.
 */
const refuseNationalGrants: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const user = { ...originalDoc, ...data } as User
  if (!hasRole(user, 'guest', 'player') || !user.contextAccess?.length) return data
  const before = new Set((originalDoc?.role === user.role ? (originalDoc?.contextAccess ?? []) : []).map((grant: { context?: unknown }) => idOf(grant.context)))
  const { tree } = await getScope(req)
  const refused = user.contextAccess.findIndex(({ context }) => {
    const id = idOf(context)
    return id != null && !before.has(id) && tree.byId.has(id) && isClosedToOutsiders(tree, id)
  })
  if (refused < 0 || (user.role === 'player' && (await livesInAzania(req, playerNames(user))))) return data
  throw new ValidationError({
    collection: 'users',
    errors: [
      {
        path: `contextAccess.${refused}.context`,
        message: 'Only Azania’s own people write here. Invite someone from outside to the Guest Column, or have them ask for a press licence at /account/press.',
      },
    ],
    req,
  })
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'username', 'players', 'role'],
    group: 'Administration',
  },
  // Pure username/password auth. The nation owns no mail domain and no email
  // adapter is configured, so accounts carry no email address at all; admins
  // reset forgotten passwords from this panel (Users → edit → password).
  auth: {
    loginWithUsername: {
      allowEmailLogin: false,
      requireEmail: false,
      requireUsername: true,
    },
  },
  access: {
    // The admin panel is for staff and for members granted access to at least
    // one context, checked against the database on every admin request, so a
    // change applies immediately. Everyone else has their own account page on
    // the front end (src/app/(frontend)/account): Payload's "Unauthorized"
    // page redirects there (src/components/admin/RedirectToAccount.tsx).
    admin: ({ req }) => canUseAdmin(req.user),
    create: isAdmin,
    delete: isAdmin,
    // Lifting the lock after too many wrong passwords; Payload would let anyone signed in do it for anyone.
    unlock: isAdmin,
    // Staff see every account (author bylines in the admin UI). Members, who
    // may be representatives of other nations, see only their own.
    read: ({ req }) => {
      if (hasRole(req.user, 'editor', 'admin')) return true
      if (req.user) return { id: { equals: req.user.id } }
      return false
    },
    update: ({ req }) => {
      if (hasRole(req.user, 'admin')) return true
      if (req.user) return { id: { equals: req.user.id } }
      return false
    },
  },
  hooks: {
    beforeChange: [refuseNationalGrants, claimSettled],
    afterChange: [followMinecraftName, followShownPass],
    beforeDelete: [takePass],
    afterDelete: [takeShownPass],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      label: 'Display name',
      required: true,
      admin: {
        description:
          'Shown in the admin panel, and as the byline of articles without a byline profile.',
      },
    },
    {
      // The names they play under, either or both. Admins' alone to set: they decide, on Azania Maps, which towns
      // someone lives in and so may draw in or picture (src/maps/cartography.ts → playerNames, src/access/abroad.ts),
      // so nobody may claim another player's name.
      type: 'row',
      fields: [
        {
          ...minecraftNameField(
            'The name they play under on a computer. The default name and head on their byline profiles, and on Azeegle Maps it tells which towns they live in. Only admins may change it.',
            'A name with a dot in front is a Bedrock one: enter it under Bedrock name.',
            '50%',
          ),
          access: { update: isAdminField },
        },
        {
          ...bedrockNameField(
            'The name they play under on a phone, tablet or console, if they do. The map shows it with a dot in front, which is added here if left out. The towns this name lives in count as theirs too. Only admins may change it.',
            '50%',
          ),
          access: { update: isAdminField },
        },
      ],
    },
    {
      // Both names in one column of the list of users, the Bedrock one marked with a phone; nothing in the form.
      name: 'players',
      type: 'ui',
      label: 'Minecraft name',
      admin: { components: { Cell: '/components/admin/PlayersCell#PlayersCell' } },
    },
    {
      // Permissions only. In-world roles ("Co-Leader", "Editor-in-Chief") live
      // on byline profiles (src/collections/Profiles.ts). The stored values
      // keep their original names; only the labels describe what they allow.
      name: 'role',
      type: 'select',
      label: 'Access level',
      required: true,
      defaultValue: 'resident',
      options: [
        { label: 'Resident: no admin access, except the contexts granted below', value: 'resident' },
        {
          label: 'Guest: a writer from outside Azania; only the contexts granted below, and nothing for members',
          value: 'guest',
        },
        {
          label: 'Player: joined by invitation, from any nation; a member while they live in one of Azania’s towns',
          value: 'player',
        },
        { label: 'Editor: publish in every context', value: 'editor' },
        { label: 'Admin: everything, including accounts and contexts', value: 'admin' },
      ],
      access: {
        // Only admins may grant or change roles.
        create: isAdminField,
        update: isAdminField,
      },
      saveToJWT: true,
      admin: {
        description:
          'Residents have the resident area, plus the contexts granted under Context access. Guests are the same, for writers from outside Azania, but see nothing meant for members (lists shown to members). Editors and admins act in every context. Roles within Azania ("Co-Leader") are set on Profiles.',
      },
    },
    {
      name: 'contextAccess',
      type: 'array',
      label: 'Context access',
      labels: { singular: 'Grant', plural: 'Grants' },
      access: {
        create: isAdminField,
        update: isAdminField,
      },
      admin: {
        description:
          'For members: each grant covers a context and everything below it. Write drafts, publish, or manage (publish, and create and edit the contexts below). Editors and admins don’t need grants.',
        condition: (data) => data?.role !== 'admin' && data?.role !== 'editor',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'context', type: 'relationship', relationTo: 'contexts', required: true, admin: { width: '60%' } },
            {
              name: 'level',
              type: 'select',
              required: true,
              defaultValue: 'write',
              options: LEVELS.map((value) => ({ label: LEVEL_LABELS[value], value })),
              admin: { width: '40%' },
            },
          ],
        },
      ],
    },
    {
      // Drawing rights on Azania Maps (src/access/maps.ts). Mayors draw on
      // /maps, not in this panel, so these grant no admin access.
      type: 'collapsible',
      label: 'Azeegle Maps',
      admin: {
        initCollapsed: true,
        // Admins may do all of it; editors draw anywhere already, and may only be made diplomats.
        condition: (data) => data?.role !== 'admin',
      },
      fields: [
        {
          name: 'mayorOf',
          type: 'relationship',
          relationTo: 'towns',
          hasMany: true,
          label: 'Mayor of',
          access: { create: isAdminField, update: isAdminField },
          admin: {
            description:
              'Draw and edit places, roads and events inside these towns’ claims on Azeegle Maps, and write the town’s description. Towns → a town shows who Towny says rules it.',
            condition: (data) => data?.role !== 'editor',
          },
        },
        {
          // How far they may draw on Azania Maps (src/maps/cartography.ts).
          name: 'cartography',
          type: 'select',
          label: 'Cartography',
          defaultValue: 'none',
          options: CARTOGRAPHY.map((value) => ({ label: CARTOGRAPHY_LABELS[value], value })),
          access: { create: isAdminField, update: isAdminField },
          admin: {
            description:
              'Where they may draw and edit places, roads and events on Azeegle Maps. Their own towns: those they are mayor of and those their Java or Bedrock name lives in. All of Azania’s towns: inside any town’s claims. International and outside bounds: anywhere, national roads between towns included. A mayor always draws in their own towns.',
            condition: (data) => data?.role !== 'editor',
          },
        },
        {
          // Anyone adds in the town they live in (src/maps/standing.ts); this stops it.
          name: 'mapBarred',
          type: 'checkbox',
          label: 'Kept from the map',
          defaultValue: false,
          access: { create: isAdminField, update: isAdminField },
          admin: {
            description:
              'Any player may add places, roads and events in the town they live in. Tick to stop this account: it adds and changes nothing, unless a rank or a mayorship above lets it, and it reviews no places.',
            condition: (data) => data?.role !== 'editor',
          },
        },
        {
          // Azeegle Pass (src/pass/pass.ts): its holder's to say, on the pass itself.
          name: 'passShown',
          type: 'checkbox',
          defaultValue: false,
          access: { create: () => false, update: () => false },
          admin: { hidden: true },
        },
        {
          name: 'photographer',
          type: 'checkbox',
          label: 'May add photos',
          defaultValue: false,
          access: { create: isAdminField, update: isAdminField },
          admin: {
            description: 'Someone who joined by invitation adds no photos until this is ticked.',
            condition: (data) => data?.role === 'player',
          },
        },
        {
          name: 'undoMapWork',
          type: 'ui',
          admin: { components: { Field: '/components/admin/UndoMapWork#UndoMapWork' } },
        },
        {
          // Azania's stance toward other nations, set from a nation's panel on
          // Azania Maps (src/app/(frontend)/maps/diplomacy/route.ts).
          name: 'diplomat',
          type: 'checkbox',
          label: 'Diplomat',
          defaultValue: false,
          access: { create: isAdminField, update: isAdminField },
          admin: {
            description:
              'Set where Azania stands with other nations (allied, at war, …) from their panels on Azeegle Maps. Admins can always.',
          },
        },
      ],
    },
    {
      // Who they say they are, and the code they post for an admin to confirm it by (src/lib/claims.ts), never by hand.
      type: 'row',
      fields: [
        {
          name: 'claim',
          type: 'text',
          label: 'Says they are',
          access: { create: () => false, update: () => false },
          admin: {
            readOnly: true,
            width: '50%',
            description: 'Not confirmed yet. Do it at /confirm once they’ve posted the code, or enter the name above.',
            condition: (data) => Boolean(data?.claim),
          },
        },
        {
          name: 'claimCode',
          type: 'text',
          label: 'Code',
          unique: true,
          index: true,
          access: { create: () => false, update: () => false },
          admin: { readOnly: true, width: '50%', condition: (data) => Boolean(data?.claimCode) },
        },
      ],
    },
    {
      // Set by the sign-up and the walk in the game (src/lib/walk.ts), never by hand.
      type: 'row',
      fields: [
        {
          name: 'invite',
          type: 'relationship',
          relationTo: 'invites',
          access: { create: () => false, read: isAdminField, update: () => false },
          admin: { readOnly: true, width: '50%', description: 'The invitation they signed up with.', condition: (data) => data?.role === 'player' },
        },
        {
          name: 'walkedAt',
          type: 'date',
          label: 'Last proved in the game',
          access: { create: () => false, update: () => false },
          admin: { readOnly: true, width: '50%', date: { pickerAppearance: 'dayAndTime' }, condition: (data) => Boolean(data?.walkedAt) },
        },
      ],
    },
    {
      // Azeegle GovSec, the intelligence service (src/access/govsec.ts). Nobody has it by default but admins.
      type: 'collapsible',
      label: 'Azeegle GovSec',
      admin: {
        initCollapsed: true,
        condition: (data) => data?.role !== 'admin' && data?.role !== 'guest',
      },
      fields: [
        {
          name: 'clearance',
          type: 'select',
          label: 'Clearance',
          defaultValue: 'none',
          options: Object.entries(CLEARANCES).map(([value, label]) => ({ label, value })),
          access: { create: isAdminField, read: isOwnClearance, update: isAdminField },
          admin: {
            description:
              'What they may read of what GovSec knows. An analyst reads about players, towns and nations abroad; a director about Azania’s own residents, too. Admins read all of it; guests never any. Taken away, it’s gone at once.',
          },
        },
        {
          name: 'clearedNations',
          type: 'text',
          hasMany: true,
          label: 'Only these nations',
          access: { create: isAdminField, read: isOwnClearance, update: isAdminField },
          admin: {
            description: 'The nations abroad they may read about, by name. Left empty, all of them. Azania takes a director’s clearance; naming it here doesn’t give it.',
            condition: (data) => data?.clearance === 'analyst' || data?.clearance === 'director',
          },
        },
      ],
    },
  ],
}
