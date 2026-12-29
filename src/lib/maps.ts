import { unstable_cache } from 'next/cache'
import type { Payload, Where } from 'payload'
import { cache } from 'react'

import { articleHref } from '@/components/site/format'
import { getTowns, type Town } from '@/lib/dynmap'
import { OFFICIAL, type Statement } from '@/maps/statements'

import {
  mapEvent,
  mapPhoto,
  mapPlace,
  NO_NATION,
  photoIdsOf,
  photosOf,
  spoken,
  mapRoad,
  mapTown,
  mapView,
  type MapData,
  type MapEvent,
  type MapPhoto,
  type MapPlace,
  type MapRoad,
  type MapTown,
  type MapViewData,
  type Relation,
} from '@/maps/data'
import { spawnsFrom } from '@/maps/claims'
import type { AbroadPhotoRow } from '@/maps/photos'
import type { Outline } from '@/maps/geo'
import { showReviews, type PlaceReviews } from '@/maps/reviews'
import { isStance, isTownKind, type Stance } from '@/maps/registry'
import type { Article, Town as TownDoc } from '@/payload-types'

import { fromDatabase } from './database'
import { stampedAt, stampedAtEvent } from './pass'
import { reviewsOf } from './reviews'

/**
 * Read-side data for Azania Maps' pages (src/app/(frontend)/maps): the
 * nation as the map draws it and the particulars of whatever's opened.
 * Nothing here looks at who's asking — the pages are cached for everyone
 * alike, and the browser asks /session for the visitor's own rights
 * (src/maps/data.ts → mapRightsOf). Everything the site stores is read
 * here; the pictures come from the tile cache. A read that fails throws, so
 * that no page is cached without its towns (./database.ts).
 */

const ALL = { limit: 0, pagination: false as const, depth: 0 }

/** Azania's diplomacy as the map shows it, from Settings → Azania Maps: every relation with a nation and a stance. */
type RelationRow = { nation?: string | null; stance?: string | null; note?: string | null; statement?: number | { id: number } | null }
export const relationsOf = (relations: RelationRow[] | null | undefined, statements: Map<number, Statement> = new Map()): Relation[] =>
  (relations ?? [])
    .filter((relation) => relation.nation?.trim() && isStance(relation.stance))
    .map((relation) => ({
      nation: relation.nation!.trim(),
      stance: relation.stance as Stance,
      note: relation.note?.trim() || null,
      statement: statements.get(idOf(relation.statement) ?? -1) ?? null,
    }))

const idOf = (value: number | { id: number } | null | undefined): number | undefined =>
  typeof value === 'number' ? value : value?.id

/** The official statements the stances link, by id: one light read, and none when no stance has one. */
export async function statementsOf(payload: Payload, relations: RelationRow[] | null | undefined): Promise<Map<number, Statement>> {
  const ids = [...new Set((relations ?? []).map((relation) => idOf(relation.statement)).filter((id): id is number => id !== undefined))]
  if (ids.length === 0) return new Map()
  const { docs } = await payload.find({
    collection: 'articles',
    where: { and: [{ id: { in: ids } }, OFFICIAL] },
    ...ALL,
    depth: 1,
    select: { title: true, slug: true, context: true, publishedAt: true },
  })
  return new Map(
    docs.map((doc) => {
      const article = doc as Article
      return [article.id, { id: article.id, title: article.title, href: articleHref(article), date: article.publishedAt ?? null }]
    }),
  )
}

/** The whole nation, once per render. */
export const getMapData = cache(async (): Promise<MapData> => {
  return fromDatabase(async (payload) => {
    const [towns, places, roads, events, settings, companies] = await Promise.all([
      payload.find({
        collection: 'towns',
        where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
        sort: 'name',
        ...ALL,
      }),
      payload.find({ collection: 'places', sort: 'name', ...ALL }),
      payload.find({ collection: 'roads', sort: 'name', ...ALL }),
      payload.find({ collection: 'events', sort: 'startsAt', ...ALL }),
      payload.findGlobal({ slug: 'azania-maps', depth: 0 }),
      payload.find({ collection: 'companies', where: { state: { equals: 'registered' } }, sort: 'name', ...ALL, select: { name: true, slug: true, awning: true, sign: true, trade: true, townKey: true } }),
    ])
    const present = <T>(value: T | null): value is T => value !== null
    // The photos of the places, the towns and the nation itself, in one more read, only when there are any.
    const photoIds = [...new Set([...places.docs, ...towns.docs, settings].flatMap(photoIdsOf))]
    const media = photoIds.length
      ? await payload.find({
          collection: 'media',
          where: { id: { in: photoIds } },
          ...ALL,
          // The file's name too: a media document's address is worked out from it as it's read, and comes back empty without.
          select: { alt: true, url: true, filename: true, width: true, height: true, mimeType: true, sizes: true, addedBy: true },
        })
      : null
    const photos = new Map((media?.docs ?? []).flatMap((doc) => {
      const photo = mapPhoto(doc)
      return photo ? [[doc.id, photo] as const] : []
    }))
    return {
      towns: towns.docs.map((town) => mapTown(town, photos)),
      places: places.docs.map((place) => mapPlace(place, photos)).filter(present),
      roads: roads.docs.map(mapRoad).filter(present),
      events: events.docs.map(mapEvent).filter(present),
      // Only the diplomacy and the nation's photos: the rest of the settings stay with the admins.
      relations: relationsOf(settings.relations, await statementsOf(payload, settings.relations)),
      companies: companies.docs.map(({ id, name, slug, awning, sign, trade, townKey }) => ({ id, name, slug, awning, sign, trade, townKey: townKey ?? null })),
      nation: { photos: photosOf(settings, photos) },
    }
  }, { towns: [], places: [], roads: [], events: [], relations: [], companies: [], nation: NO_NATION })
})

/**
 * The photos of a town or a nation abroad (Abroad photos), for its page:
 * read as the page renders, so they're kept with it and cost no visitor
 * anything, and never with getMapData, which every page carries. Most
 * have none, and no row: one small query finds that.
 */
export async function getAbroadPhotos(row: AbroadPhotoRow | null): Promise<{ photos: MapPhoto[]; about: string | null }> {
  const none = { photos: [], about: null }
  if (!row?.key) return none
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'abroad-photos',
      where: { and: [{ kind: { equals: row.kind } }, { key: { equals: row.key } }] },
      limit: 1,
      pagination: false,
      // The media with it, their files' addresses worked out as they're read.
      depth: 1,
      select: { photos: true, about: true },
    })
    return { photos: photosOf(docs[0]), about: docs[0]?.about ?? null }
  }, none)
}

/** The articles that name a town, place or event among their locations. */
export async function getArticlesAbout(
  relationTo: 'towns' | 'places' | 'events',
  id: number,
  limit = 8,
): Promise<Article[]> {
  return fromDatabase(async (payload) => {
    const where: Where = {
      and: [
        { _status: { equals: 'published' } },
        { 'locations.relationTo': { equals: relationTo } },
        { 'locations.value': { equals: id } },
      ],
    }
    const { docs } = await payload.find({
      collection: 'articles',
      where,
      sort: '-publishedAt',
      limit,
      depth: 1,
    })
    return docs
  }, [])
}

/** The articles that name a town abroad (Articles → townsAbroad), however its name is spaced there. */
export async function getArticlesAboutTownAbroad(name: string, limit = 8): Promise<Article[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'articles',
      where: { and: [{ _status: { equals: 'published' } }, { 'townsAbroad.name': { in: [...new Set([name, spoken(name)])] } }] },
      sort: '-publishedAt',
      limit,
      depth: 1,
    })
    return docs
  }, [])
}

/** The articles that name a nation (Articles → nations), however its name is spaced or cased there. */
export async function getArticlesAboutNation(name: string, limit = 8): Promise<Article[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'articles',
      where: { and: [{ _status: { equals: 'published' } }, { 'nations.name': { in: [...new Set([name, spoken(name)])] } }] },
      sort: '-publishedAt',
      limit,
      depth: 1,
    })
    return docs
  }, [])
}

/** What players say of a place, for its page: read as the page renders, so no reader costs anything. */
export async function getPlaceReviews(data: MapData, place: MapPlace): Promise<PlaceReviews> {
  const company = data.companies.find(({ id }) => id === place.company)?.slug ?? null
  return fromDatabase((payload) => reviewsOf(payload, place, company), showReviews([], false, 0))
}

/** How many players have a place's stamp in their Azeegle Pass, for its page: a number, never who. */
export const getStampedAt = (place: MapPlace): Promise<number> => fromDatabase((payload) => stampedAt(payload, place), 0)

/** How many have an event's stamp, for its page. */
export const getStampedAtEvent = (event: number): Promise<number> => fromDatabase((payload) => stampedAtEvent(payload, event), 0)

export type CensusPoint = { date: string; residents: number; chunks: number }

/** A town's daily census, oldest first, the last `days` days. */
export async function getTownCensus(townId: number, days = 365): Promise<CensusPoint[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'town-census',
      where: {
        and: [{ town: { equals: townId } }, { date: { greater_than_equal: sinceDate(days) } }],
      },
      sort: 'date',
      select: { date: true, residents: true, chunks: true },
      ...ALL,
    })
    return docs.map((row) => ({ date: row.date, residents: row.residents, chunks: row.chunks }))
  }, [])
}

/** The nation's totals per day: every Azanian town's residents and chunks, summed. */
export async function getNationCensus(days = 365): Promise<CensusPoint[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'town-census',
      // Players' towns only: a held quarry's bot and fixed claims aren't growth.
      where: { and: [{ date: { greater_than_equal: sinceDate(days) } }, { 'town.kind': { equals: 'town' } }] },
      sort: 'date',
      select: { date: true, residents: true, chunks: true },
      ...ALL,
    })
    const byDay = new Map<string, CensusPoint>()
    for (const row of docs) {
      const day = byDay.get(row.date) ?? { date: row.date, residents: 0, chunks: 0 }
      day.residents += row.residents
      day.chunks += row.chunks
      byDay.set(row.date, day)
    }
    return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
  }, [])
}

const sinceDate = (days: number) =>
  new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)

export const findTown = (data: MapData, slug: string): MapTown | null =>
  data.towns.find((town) => town.slug === slug) ?? null
export const findPlace = (data: MapData, id: number): MapPlace | null =>
  data.places.find((place) => place.id === id) ?? null
export const findRoad = (data: MapData, id: number): MapRoad | null =>
  data.roads.find((road) => road.id === id) ?? null
export const findEvent = (data: MapData, id: number): MapEvent | null =>
  data.events.find((event) => event.id === id) ?? null

/** A town's full record, for its page: the about text and the residents' names. */
export async function getTownRecord(id: number): Promise<{ about: string | null; residents: string[] } | null> {
  return fromDatabase(async (payload) => {
    const town = await payload.findByID({ collection: 'towns', id, depth: 0, disableErrors: true })
    if (!town) return null
    const residents = Array.isArray(town.residents)
      ? town.residents.filter((name): name is string => typeof name === 'string')
      : []
    return { about: town.about ?? null, residents }
  }, null)
}

/** A stored town in the shape the Rulercraft map gives it (src/lib/dynmap.ts → Town). */
const townOf = (doc: TownDoc): Town => ({
  id: doc.townyId ?? null,
  name: doc.name,
  home:
    doc.home?.x != null && doc.home?.z != null
      ? { x: doc.home.x, y: doc.home.y ?? 64, z: doc.home.z }
      : null,
  outlines: Array.isArray(doc.claims) ? (doc.claims as Outline[]) : [],
  outposts: spawnsFrom(doc.outposts),
  ruler: doc.ruler ?? null,
  residents: Array.isArray(doc.residents)
    ? doc.residents.filter((name): name is string => typeof name === 'string')
    : [],
  nation: doc.nation ?? null,
  culture: doc.culture ?? null,
  religion: doc.religion ?? null,
  founded: doc.founded ?? null,
  publicSpawn: doc.publicSpawn ?? null,
  kind: isTownKind(doc.kind) ? doc.kind : 'town',
  siteNote: doc.siteNote ?? null,
  income: doc.income ?? null,
  resource: doc.resource ?? null,
})

/** Any town on the live map, by lower-cased name, kept an hour; throws while the map is down, so that isn't kept. */
const liveTown = unstable_cache(
  async (key: string): Promise<Town | null> => {
    const towns = await getTowns()
    if (!towns) throw new Error('The Rulercraft map is not answering.')
    return towns.get(key) ?? null
  },
  ['rulercraft-town'],
  { revalidate: 3600 },
)

/**
 * A town by name for the Map block and its clippings. Azania's own come from
 * the database, synced from the Rulercraft map every day, so a page with a
 * town map neither waits on the map's 5 MB marker file nor stops being
 * cached; any other town comes from the live map, its answer kept an hour
 * (the read inside unstable_cache doesn't make the page dynamic). Null when
 * there's no such town; 'offline' when only the live map could say, and it
 * isn't answering. While the database fails, the live map answers for
 * Azania's towns too; when it can't either, this throws, rather than have a
 * page kept that says a town isn't there.
 */
export async function getTownByName(name: string | null | undefined): Promise<Town | null | 'offline'> {
  const wanted = name?.trim()
  if (!wanted) return null
  const key = wanted.toLowerCase()
  let failure: { error: unknown } | null = null
  try {
    const stored = await fromDatabase(async (payload) => {
      const { docs } = await payload.find({
        collection: 'towns',
        where: {
          and: [{ name: { like: wanted } }, { azanian: { equals: true } }, { present: { equals: true } }],
        },
        limit: 10,
        depth: 0,
      })
      return docs.find((doc) => doc.name.toLowerCase() === key) ?? null
    }, null)
    if (stored) return townOf(stored)
  } catch (error) {
    failure = { error }
  }
  const live = await liveTown(key).catch(() => 'offline' as const)
  if (failure && (live === null || live === 'offline')) throw failure.error
  return live
}

/** A map view by id, for the Map block and for ?view=. */
export async function getMapView(id: number): Promise<MapViewData | null> {
  return fromDatabase(async (payload) => {
    const doc = await payload.findByID({ collection: 'map-views', id, depth: 0, disableErrors: true })
    return doc && mapView(doc)
  }, null)
}
