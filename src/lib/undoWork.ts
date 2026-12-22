import type { Payload } from 'payload'

import { SERVERS_OWN } from '../collections/maps/shared'

/**
 * Undoes what one account did to the map since a day, for an admin cleaning
 * up after someone: what they added goes in the trash, what they took away
 * comes back, and what they changed goes back to how it was before their
 * first change since then. An entry someone else has changed after them is
 * left alone and counted, as putting it back would undo that person's
 * work too.
 */

const FEATURES = ['places', 'roads', 'events'] as const

export type Undone = { removed: number; restored: number; reverted: number; left: number }

const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : typeof (value as { id?: unknown } | null)?.id === 'number' ? (value as { id: number }).id : null

export async function undoWork(payload: Payload, user: number, since: Date, by: number): Promise<Undone> {
  const done: Undone = { removed: 0, restored: 0, reverted: 0, left: 0 }
  const from = since.toISOString()
  const context = { [SERVERS_OWN]: true }
  for (const collection of FEATURES) {
    const added = await payload.find({
      collection,
      where: { and: [{ createdBy: { equals: user } }, { createdAt: { greater_than_equal: from } }] },
      limit: 0,
      pagination: false,
      depth: 0,
    })
    for (const { id } of added.docs) {
      await payload.update({ collection, id, data: { deletedAt: new Date().toISOString(), deletedBy: by, keepInTrash: false }, depth: 0, context })
      done.removed++
    }

    const taken = await payload.find({
      collection,
      where: { and: [{ deletedBy: { equals: user } }, { deletedAt: { greater_than_equal: from } }, { createdBy: { not_equals: user } }] },
      trash: true,
      limit: 0,
      pagination: false,
      depth: 0,
    })
    for (const { id } of taken.docs) {
      await payload.update({ collection, id, data: { deletedAt: null, deletedBy: null, keepInTrash: false }, trash: true, depth: 0, context })
      done.restored++
    }

    const touched = await payload.findVersions({
      collection,
      where: { and: [{ 'version.updatedBy': { equals: user } }, { createdAt: { greater_than_equal: from } }] },
      limit: 0,
      pagination: false,
      depth: 0,
      select: { parent: true },
    })
    for (const id of new Set(touched.docs.map(({ parent }) => idOf(parent)).filter((parent): parent is number => parent !== null))) {
      const current = await payload.findByID({ collection, id, depth: 0, disableErrors: true })
      // Their own addition, gone already, or gone since.
      if (!current || idOf(current.createdBy) === user) continue
      if (idOf(current.updatedBy) !== user) {
        done.left++
        continue
      }
      const versions = await payload.findVersions({ collection, where: { parent: { equals: id } }, sort: '-createdAt', limit: 0, pagination: false, depth: 0 })
      const good = versions.docs.find(({ createdAt, version }) => createdAt < from || idOf(version.updatedBy) !== user)
      if (!good) {
        done.left++
        continue
      }
      const { id: _id, createdAt: _made, updatedAt: _changed, ...kept } = good.version as unknown as Record<string, unknown>
      await payload.update({ collection, id, data: { ...kept, deletedAt: null } as never, depth: 0, context })
      done.reverted++
    }
  }
  return done
}
