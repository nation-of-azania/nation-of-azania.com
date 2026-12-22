import { randomBytes } from 'node:crypto'

import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'

import { hasRole, isAdmin, type Role } from '../access'

/**
 * Invitations: accounts are for players someone has invited, from any
 * nation. Whoever opens /join/<code> proves which player they are by a short
 * walk in the game (src/lib/walk.ts) and makes their own account. An
 * invitation says how many may use it and until when; deleting one, or
 * closing it, leaves the accounts made with it as they are.
 */

const DAY_MS = 86_400_000
export const INVITE_DAYS = 30

/** 15 URL-safe characters: 90 random bits. */
const newCode = () => randomBytes(11).toString('base64url')

const prepare: CollectionBeforeChangeHook = ({ data, operation, req }) => {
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
    defaultColumns: ['note', 'code', 'used', 'most', 'expiresAt', 'closed'],
    description: 'Links that let a player of Rulercraft, from any nation, make an account. Save one, then copy its link.',
    hidden: ({ user }) => !hasRole(user as { role?: Role | null }, 'admin'),
  },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  hooks: { beforeChange: [prepare] },
  fields: [
    { name: 'link', type: 'ui', admin: { components: { Field: '/components/admin/InviteLink#InviteLink' } } },
    {
      name: 'note',
      type: 'text',
      required: true,
      maxLength: 80,
      admin: { description: 'Who it’s for, to know which is which (“Brasil’s mayors”). Only admins see it.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'most', type: 'number', label: 'How many may use it', required: true, defaultValue: 1, min: 1, max: 100, admin: { width: '50%' } },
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
