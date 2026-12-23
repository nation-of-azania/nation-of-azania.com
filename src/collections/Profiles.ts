import type {
  Access,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  FieldAccess,
} from 'payload'

import { ValidationError } from 'payload'

import { hasRole, isEditorOrAdminField } from '../access'
import { isForeign, refusal } from '../access/press'
import { can, contextIdsWith, getScope } from '../access/scope'
import { askOfOpenProfiles } from '../access/unsigned'
import { isUnsignedDesign } from '../contexts/designs'
import { minecraftNameField } from '../fields/minecraftName'

const idOf = (value: unknown): number | undefined =>
  typeof value === 'number' ? value : (value as { id?: number } | null | undefined)?.id

/** Staff manage every profile; everyone else only their own. */
const canManage: Access = ({ req }) => {
  if (hasRole(req.user, 'editor', 'admin')) return true
  if (req.user) return { owner: { equals: req.user.id } }
  return false
}

/** Field access: whose profile it is. A pen name's owner is for the owner and staff; nobody else needs anyone's. */
const canSeeOwner: FieldAccess = ({ req, doc }) => {
  if (hasRole(req.user, 'editor', 'admin')) return true
  if (!req.user) return false
  // Without a profile, it is asked of the field in general: a filter (the byline menu's), a new profile's form.
  return !doc || idOf(doc.owner) === req.user.id
}

/**
 * Members always own the profiles they create, and make them only for contexts
 * they can write in. Name and Java name default to the owner's, so a
 * profile usually needs only a role and a context. Not in an underground
 * paper: a profile there is a pen name, and filling in the owner's name and
 * head would give them away.
 */
const fillDefaults: CollectionBeforeValidateHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (!data) return data
  const scope = await getScope(req)
  if (req.user && !hasRole(req.user, 'editor', 'admin')) {
    if (operation === 'create') data.owner = req.user.id
    const contexts: unknown[] = Array.isArray(data.contexts) ? data.contexts : []
    if (contexts.some((context) => !can(scope, idOf(context), 'write'))) {
      throw new ValidationError({
        collection: 'profiles',
        errors: [{ path: 'contexts', message: 'Choose only contexts you can write in.' }],
        req,
      })
    }
  }
  const signs: unknown[] = data.contexts ?? originalDoc?.contexts ?? []
  if (signs.some((context) => isUnsignedDesign(scope.tree.designOf(idOf(context) ?? -1)))) return data
  const ownerId = idOf(data.owner ?? originalDoc?.owner)
  if (ownerId && (!data.name || !data.minecraftName)) {
    const owner = await req.payload
      .findByID({ collection: 'users', id: ownerId, depth: 0, req })
      .catch(() => null)
    if (owner) {
      data.name ||= owner.minecraftName || owner.name
      // Null, not undefined, when neither has one: undefined would keep the profile's old name when it's cleared.
      data.minecraftName ||= owner.minecraftName || null
    }
  }
  return data
}

/** Set by the server's own changes to a byline, such as following a player's new name (src/collections/Users.ts). */
export const BY_SERVER = 'azaniaByServer'

/**
 * How a foreign firm's people sign is made with the licence, as the player
 * they proved to be (src/collections/PressLicences.ts), and is staff's to
 * change. A byline shows on every article already published, so a writer
 * who could edit theirs could put any name and any words over a piece that
 * was passed.
 */
const keepForeignBylines: CollectionBeforeValidateHook = async ({ data, originalDoc, req }) => {
  if (!req.user || hasRole(req.user, 'editor', 'admin') || req.context[BY_SERVER]) return data
  const scope = await getScope(req)
  const contexts: unknown[] = [...(originalDoc?.contexts ?? []), ...(Array.isArray(data?.contexts) ? data.contexts : [])]
  if (contexts.some((context) => isForeign(scope, idOf(context)))) throw refusal('A foreign firm’s bylines come with its licence. Ask Azania’s staff to change one.')
  return data
}

const keepForeignBylinesThere: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (!req.user || hasRole(req.user, 'editor', 'admin')) return
  const profile = await req.payload.findByID({ collection: 'profiles', id, depth: 0, disableErrors: true, req })
  await keepForeignBylines({ data: {}, originalDoc: profile, req } as unknown as Parameters<CollectionBeforeValidateHook>[0])
}

/** The admin panel's label for a profile, e.g. "IPaaat · Co-Leader (Government)". */
const setLabel: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const name = data.name ?? originalDoc?.name
  const title = data.title ?? originalDoc?.title
  const { tree } = await getScope(req)
  const contexts: unknown[] = data.contexts ?? originalDoc?.contexts ?? []
  const where = contexts
    .map((context) => tree.byId.get(idOf(context) ?? -1)?.name)
    .filter(Boolean)
    .join(', ')
  data.label = `${name} · ${title}${where ? ` (${where})` : ''}`
  return data
}

/**
 * Byline profiles: how a person is credited on an article. One account can
 * hold several, e.g. "IPaaat, Co-Leader" for Government and "IPaaat,
 * Editor-in-Chief" for the Times. A profile signs articles in the contexts it
 * was made for and everything below them. Profiles without an owner are
 * shared bylines ("The Editors", or someone without an account).
 */
export const Profiles: CollectionConfig = {
  slug: 'profiles',
  admin: {
    useAsTitle: 'label',
    defaultColumns: ['name', 'title', 'contexts', 'owner', 'active'],
    group: 'Content',
    description:
      'How people are credited on articles: a name and a role in a context. Create one for each role you write in; switch it off when the role ends.',
  },
  access: {
    read: () => true,
    // Whoever writes somewhere: a byline signs articles, and fillDefaults holds it to the contexts they write in.
    create: async ({ req }) => Boolean(req.user) && contextIdsWith(await getScope(req), 'write').length > 0,
    update: canManage,
    delete: canManage,
  },
  hooks: {
    beforeOperation: [askOfOpenProfiles],
    beforeValidate: [keepForeignBylines, fillDefaults],
    beforeChange: [setLabel],
    beforeDelete: [keepForeignBylinesThere],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      admin: { description: 'Shown in the byline. Defaults to the owner’s Java name, or their display name; in an underground paper, choose a pen name.' },
    },
    {
      name: 'title',
      type: 'text',
      label: 'Role',
      required: true,
      admin: {
        description: 'Their role in this context, e.g. "Co-Leader" or "Editor-in-Chief".',
      },
    },
    {
      name: 'contexts',
      type: 'relationship',
      relationTo: 'contexts',
      hasMany: true,
      required: true,
      minRows: 1,
      admin: {
        description:
          'Where this byline signs: these contexts and everything below them, e.g. Government for "Co-Leader".',
      },
      filterOptions: async ({ req }) => {
        const scope = await getScope(req)
        return scope.staff || !req.user ? true : { id: { in: [...contextIdsWith(scope, 'write'), -1] } }
      },
    },
    minecraftNameField(
      'Their head is the avatar unless one is uploaded below. Defaults to the owner’s, except in an underground paper.',
      'A Bedrock name has no head to show. Leave this empty, or upload an avatar below.',
    ),
    {
      name: 'avatar',
      type: 'upload',
      relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image' } },
      admin: { description: 'Optional. Replaces the Minecraft head.' },
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      defaultValue: ({ user }) => user?.id,
      admin: {
        position: 'sidebar',
        description:
          'The account that writes as this profile. Leave empty for a shared byline such as "The Editors".',
      },
      access: {
        read: canSeeOwner,
        // Members always own their profiles (see fillDefaults).
        create: isEditorOrAdminField,
        update: isEditorOrAdminField,
      },
    },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description:
          'Switch off when the role ends: past articles keep this byline, new ones can no longer choose it.',
      },
    },
    {
      name: 'label',
      type: 'text',
      admin: { hidden: true },
    },
  ],
}
