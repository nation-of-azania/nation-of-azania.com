import { randomBytes } from 'node:crypto'

import type { CollectionBeforeChangeHook, CollectionConfig, PayloadRequest } from 'payload'

import { hasRole, isAdmin, type Role } from '../access'
import { MINECRAFT_NAME } from '../fields/minecraftName'
import { accountsOf } from '../lib/playerAccounts'

/**
 * Invitations: accounts are for players someone has invited, from any
 * nation. An admin names the player and sends the link; whoever opens
 * /join/<code> makes the account, with that name on it (src/lib/invites.ts).
 * One that names nobody is an open link, good for as many accounts as it
 * says, until when it says, each to be confirmed (src/lib/claims.ts); deleting an invitation, or closing it, leaves the accounts made with
 * it as they are.
 */

const DAY_MS = 86_400_000
export const INVITE_DAYS = 30

/** 15 URL-safe characters: 90 random bits. */
const newCode = () => randomBytes(11).toString('base64url')

const prepare: CollectionBeforeChangeHook = ({ data, operation, req }) => {
  // One account a player.
  if (data.player) data = { ...data, most: 1, note: data.note || data.player }
  if (operation !== 'create') return data
  return { ...data, code: newCode(), used: 0, ...(req.user ? { createdBy: req.user.id } : {}) }
}

const setByServer = { create: () => false, update: () => false }

export const Invites: CollectionConfig = {
  slug: 'invites',
  labels: { singular: 'Invitation', plural: 'Invitations' },
  admin: {
    group: 'Administration',
    useAsTitle: 'note',
    defaultColumns: ['note', 'player', 'used', 'most', 'expiresAt', 'closed'],
    description:
      'Links that let players of Rulercraft make an account, whether from Azania or any other nation. For one player, enter their Minecraft name and send them the link. For everyone, leave the name empty and post the link where you like: each of them gets a code to post, and you confirm who they are.',
    components: { beforeListTable: ['/components/admin/PlayersWaiting#PlayersWaiting'] },
    hidden: ({ user }) => !hasRole(user as { role?: Role | null }, 'admin'),
  },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  hooks: { beforeChange: [prepare] },
  fields: [
    { name: 'link', type: 'ui', admin: { components: { Field: '/components/admin/InviteLink#InviteLink' } } },
    {
      name: 'player',
      type: 'text',
      label: 'Minecraft name',
      maxLength: 17,
      // Once an account is made with it, the name on it is that account's to change (Users).
      access: { update: ({ doc }) => !doc?.used },
      hooks: { beforeValidate: [({ value }) => (typeof value === 'string' ? value.trim() || null : value)] },
      validate: async (value: null | string | undefined, { req, event, previousValue }: { req: PayloadRequest; event?: string; previousValue?: unknown }) => {
        if (!value) return true
        if (!MINECRAFT_NAME.test(value.trim())) return 'Enter the name as the game shows it: 3–16 letters, digits or underscores, with a dot in front for Bedrock.'
        // Looked up when it's saved, not at every key.
        if (event === 'onChange' || previousValue === value) return true
        const [account] = await accountsOf(req.payload, value.trim())
        return account ? `${value.trim()} already has an account (${account.name}). For a new password, set one under Users.` : true
      },
      admin: {
        placeholder: 'Name, or .Name on Bedrock; empty for an open link',
        description:
          'Who you’re inviting: you vouch that the link goes to them, and the account they make has this name on it. If the name lives in one of Azania’s towns they count as Azania’s own, else as a player from elsewhere; that follows them when they move. Leave it empty for an open link to post in public: whoever uses it can only look around until you confirm them at /confirm.',
      },
    },
    {
      name: 'note',
      type: 'text',
      maxLength: 80,
      validate: (value: null | string | undefined, { siblingData }: { siblingData: { player?: null | string } }) =>
        (value ?? '').length > 80
          ? 'Keep it to 80 characters.'
          : Boolean(value?.trim() || siblingData?.player?.trim()) || 'Say who it’s for, or give a Minecraft name.',
      admin: { description: 'To know which is which (“Open sign-up on Discord”). Only admins see it. With a name above, it may stay empty.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'most', type: 'number', label: 'How many may use it', required: true, defaultValue: 1, min: 1, max: 500, admin: { width: '50%', description: 'With a name above, always one. For an open link, as many accounts as you’d allow, up to 500.' } },
        {
          name: 'expiresAt',
          type: 'date',
          label: 'Until',
          required: true,
          defaultValue: () => new Date(Date.now() + INVITE_DAYS * DAY_MS).toISOString(),
          admin: { width: '50%', date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
    { name: 'closed', type: 'checkbox', defaultValue: false, admin: { description: 'Nobody else can use it.' } },
    { name: 'code', type: 'text', unique: true, index: true, access: setByServer, admin: { hidden: true } },
    { name: 'used', type: 'number', defaultValue: 0, access: setByServer, admin: { readOnly: true, description: 'Accounts made with it.' } },
    { name: 'createdBy', type: 'relationship', relationTo: 'users', access: setByServer, admin: { readOnly: true, position: 'sidebar' } },
  ],
  timestamps: true,
}
