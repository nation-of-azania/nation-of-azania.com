import { spoken } from '../maps/data'
import { isStampable, type PassPlace } from '../pass/pass'

import { getMapData } from './maps'

/**
 * What a page of Azeegle Pass is made with, the same for every reader: the
 * places there are to stamp (enough of each to draw its stamp and count
 * the sets) and Azania's towns. Read from the map's data as the map's own
 * pages read it.
 */
export async function getPassPlaces(): Promise<{ places: PassPlace[]; towns: { id: number; name: string }[] }> {
  const data = await getMapData()
  const names = new Map(data.towns.map((town) => [town.id, spoken(town.name)]))
  return {
    places: data.places
      .filter((place) => isStampable(place.category))
      .map((place) => ({ id: place.id, name: place.name, category: place.category, town: place.town, townName: place.town === null ? null : (names.get(place.town) ?? null), underConstruction: place.underConstruction })),
    towns: data.towns.map((town) => ({ id: town.id, name: town.name })),
  }
}
