import type { CollectionConfig } from 'payload'

/**
 * Walks under way: a player proving who they are in the game (src/lib/walk.ts).
 * The server's alone, and cleared away after two days.
 */
export const Walks: CollectionConfig = {
  slug: 'walks',
  admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'token', type: 'text', required: true, unique: true, index: true },
    { name: 'purpose', type: 'select', required: true, options: ['join', 'link', 'reset'] },
    // The player's name in lower case, to count a day's walks by.
    { name: 'key', type: 'text', required: true, index: true },
    { name: 'player', type: 'text', required: true },
    { name: 'invite', type: 'relationship', relationTo: 'invites' },
    { name: 'user', type: 'relationship', relationTo: 'users' },
    // Two spots, [[x, z], [x, z]]; the second is told once the first is reached.
    { name: 'spots', type: 'json', required: true },
    { name: 'reached', type: 'number', required: true, defaultValue: 0 },
    { name: 'expiresAt', type: 'date', required: true, index: true },
  ],
  timestamps: true,
}
