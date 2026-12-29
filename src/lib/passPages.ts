import { cache } from 'react'

import { spoken } from '../maps/data'
import { booksAt, booksOf, type StampBook } from '../pass/books'
import { isStampable, type PassPlace } from '../pass/pass'

import { bookCounts, madeBooks, type BookCounts } from './books'
import { fromDatabase } from './database'
import { getMapData } from './maps'

/**
 * What a page of Azeegle Pass is made with, the same for every reader: the
 * places there are to stamp (enough of each to draw its stamp), Azania's
 * towns, and every stamp book. Read from the map's data as the map's own
 * pages read it.
 */
export const getPassPlaces = cache(async (): Promise<{ places: PassPlace[]; towns: { id: number; name: string }[]; books: StampBook[] }> => {
  const [data, made] = await Promise.all([getMapData(), fromDatabase((payload) => madeBooks(payload), [])])
  const names = new Map(data.towns.map((town) => [town.id, spoken(town.name)]))
  const towns = data.towns.map((town) => ({ id: town.id, name: town.name }))
  return {
    places: data.places
      .filter((place) => isStampable(place.category))
      .map((place) => ({ id: place.id, name: place.name, category: place.category, town: place.town, townName: place.town === null ? null : (names.get(place.town) ?? null), underConstruction: place.underConstruction })),
    towns,
    books: booksOf(data.places, towns, made),
  }
})

/** How many have a book in their pass, and how many have filled it, for its page: numbers, never who. */
export const getBookCounts = (key: string): Promise<BookCounts> => fromDatabase((payload) => bookCounts(payload, key), { held: 0, sealed: 0, next: 1 })

/** The books given out at a place, and the others it's in, for its page on the map. */
export const getBooksAt = async (place: number): Promise<{ given: StampBook[]; within: StampBook[] }> => booksAt((await getPassPlaces()).books, place)
