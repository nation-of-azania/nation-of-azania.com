import type { MapData, MapEvent, MapPlace, MapRoad } from '@/maps/data'

/**
 * What the reader has just changed on the map, kept in their browser ahead
 * of the pages: those are cached for a quarter of an hour, and only the few
 * that show a change are made again for it, so any page opened meanwhile
 * may be from before it. Laid over the nation as served until the pages
 * carry something newer, or for as long as one can be old.
 */

export type FeatureKind = 'place' | 'road' | 'event'
export type Feature = MapPlace | MapRoad | MapEvent

export type Change = {
  kind: FeatureKind
  id: number
  /** As it now stands; null once it's off the map. */
  item: Feature | null
  /** When it had last been saved, by the server's clock, as far as this browser knows: anything later is news. */
  known: string
}

/** How long a page may still be from before a change: a quarter of an hour cached, and a little. */
export const CHANGE_MS = 20 * 60_000

/** Where each kind is kept: its collection, and its list on the map. */
export const COLLECTIONS = { place: 'places', road: 'roads', event: 'events' } as const

export const withChange = (changes: readonly Change[], next: Change): Change[] => [
  ...changes.filter((change) => change.kind !== next.kind || change.id !== next.id),
  next,
]

export function withChanges(served: MapData, changes: readonly Change[]): MapData {
  if (changes.length === 0) return served
  const lists: { places: MapPlace[]; roads: MapRoad[]; events: MapEvent[] } = { places: served.places, roads: served.roads, events: served.events }
  for (const change of changes) {
    const list = lists[COLLECTIONS[change.kind]] as Feature[]
    const there = list.find((item) => item.id === change.id)
    if (there?.updatedAt && there.updatedAt > change.known) continue
    const next = change.item
    lists[COLLECTIONS[change.kind]] = (
      next === null ? list.filter((item) => item.id !== change.id) : there ? list.map((item) => (item.id === change.id ? next : item)) : [...list, next]
    ) as MapPlace[] & MapRoad[] & MapEvent[]
  }
  return { ...served, ...lists }
}
