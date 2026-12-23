import type { Payload } from 'payload'

import { spoken } from '@/maps/data'

/**
 * Town names for the company form to suggest: Azania's own, from the
 * database, a few hundred bytes. The world's towns are a megabyte and more
 * (/maps/world.json), so a town abroad is typed, and looked up when saved.
 */
export async function townSuggestions(payload: Payload): Promise<string[]> {
  try {
    const { docs } = await payload.find({
      collection: 'towns',
      where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
      sort: 'name',
      limit: 200,
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { name: true },
    })
    return docs.map((town) => spoken(town.name))
  } catch {
    return []
  }
}
