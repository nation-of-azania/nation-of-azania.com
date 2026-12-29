import type { Ware } from '@/business/rules'
import {
  mapEvent,
  mapPhoto,
  mapPlace,
  mapRoad,
  mapView,
  photosOf,
  type MapEvent,
  type MapPhoto,
  type MapPlace,
  type MapRoad,
  type MapViewData,
  type Relation,
  type Whose,
} from '@/maps/data'
import type { Described } from '@/lib/describe'
import type { RoadLanes } from '@/maps/lanes'
import type { WidthSpot } from '@/maps/waters'
import type { Stretch } from '@/maps/works'
import type { AreaColour } from '@/maps/palette'
import { abroadPhotoRow, isAbroadOwner, type AbroadOwner, type PhotoOwner } from '@/maps/photos'
import type { Stance } from '@/maps/registry'
import { REVIEWS_ACT_PATH, type ReviewAct, type ReviewAnswer } from '@/maps/reviews'
import type { AbroadPhoto, AzaniaMap, Event, MapView, Media, Place, Road, Town } from '@/payload-types'

/**
 * Azania Maps' writes go through Payload's REST API from the browser, as
 * the signed-in person (the session cookie goes along), so every rule in
 * the collections applies: a mayor who reaches outside their claims is
 * refused with the server's own message, and the panels show it as it is.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    /** The HTTP status; 0 when the Registry couldn't be reached at all. */
    public readonly status: number,
    /** Where a refusal belongs, when the server says: the field it's about, and whether a check-in is over (src/maps/reviews.ts → ReviewAnswer). */
    public readonly detail: { field?: string; over?: boolean } = {},
  ) {
    super(message)
  }
}

/** Said whenever a request never reached the Registry, in place of the browser's "Failed to fetch". */
export const UNREACHABLE = 'Couldn’t reach the Registry; your connection may have dropped.'

/** Whether an error means the request never got through, so trying again is the answer. */
export const isUnreachable = (error: unknown): boolean =>
  error instanceof ApiError ? error.status === 0 : error instanceof TypeError

/** The message a failed request shows: the server's own words, or a plain line when it never answered. */
export const messageOf = (error: unknown): string =>
  isUnreachable(error)
    ? UNREACHABLE
    : error instanceof Error && error.message
      ? error.message
      : 'Something went wrong.'

/** The same, for a save: whatever happened, the draft is still in the panel. */
export const saveMessageOf = (error: unknown): string =>
  isUnreachable(error) ? `${UNREACHABLE} Nothing was lost; try saving again.` : messageOf(error)

type PayloadErrors = {
  errors?: { message?: string; data?: { errors?: { message?: string; path?: string }[] } }[]
  message?: string
  field?: string
  over?: boolean
}

/** The message Payload put in its JSON, or a plain one for the status. */
async function errorOf(response: Response): Promise<ApiError> {
  let message = ''
  let detail: ApiError['detail'] = {}
  try {
    const body = (await response.json()) as PayloadErrors
    const first = body.errors?.[0]
    const field = first?.data?.errors?.[0]
    detail = { field: body.field, over: body.over }
    message = field?.message
      ? `${field.path ? `${field.path}: ` : ''}${field.message}`
      : (first?.message ?? body.message ?? '')
  } catch {
    // Not JSON: fall through to the status.
  }
  if (!message) {
    message =
      response.status === 401
        ? 'You’re signed out. Sign in and try again.'
        : response.status === 403
          ? 'You may not change this.'
          : `The Registry answered ${response.status}.`
  }
  return new ApiError(message, response.status, detail)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      ...init,
    })
  } catch {
    // The browser's "Failed to fetch": no network, a dropped connection, a blocked request.
    throw new ApiError(UNREACHABLE, 0)
  }
  if (!response.ok) throw await errorOf(response)
  try {
    return (await response.json()) as T
  } catch {
    // Cut off mid-answer.
    throw new ApiError(UNREACHABLE, 0)
  }
}

const write = <T>(method: 'POST' | 'PATCH', path: string, data: unknown) =>
  request<{ doc: T }>(path, { method, body: JSON.stringify(data) }).then((body) => body.doc)

export type PlaceInput = {
  name: string
  category: string
  description?: string
  point: { x: number; y?: number | null; z: number }
  outline?: [number, number][] | null
  /** The outline's colour on the map; null for its category's. */
  areaColour?: AreaColour | null
  /** Media ids, in order (api.uploadPhoto). */
  photos?: number[]
  hours?: string | null
  /** What it sells, roughly (src/business/rules.ts → Ware). */
  wares?: Ware[]
  /** The company it belongs to, by id; null for none. */
  company?: number | null
  underConstruction?: boolean
}

export type RoadInput = {
  name?: string
  kind: string
  line: [number, number][]
  shape: 'straight' | 'curved'
  corners: number[]
  /** The cross-section (src/maps/lanes.ts), or null for none. */
  lanes?: RoadLanes | null
  /** The stretches that are done, while it's under construction (src/maps/works.ts); null once it's finished. */
  built?: Stretch[] | null
  openEnded?: boolean
  /** How wide a waterway is, at spots along it (src/maps/waters.ts). */
  widths?: WidthSpot[] | null
}

export type EventInput = {
  title: string
  description?: string
  startsAt: string
  endsAt?: string | null
  place?: number | null
  point?: { x: number; z: number } | null
  host?: string
  article?: number | null
}

export type ViewInput = {
  title: string
  centre: { x: number; z: number }
  span: number
  aspect: string
  layers: string[]
  drawings: unknown[]
}

/**
 * A town's or a nation's photos abroad (Abroad photos): its row is found,
 * then changed, made with its first photos, or taken away with its last,
 * since a row is only kept while it has some. The server says again who
 * may (src/collections/maps/AbroadPhotos.ts).
 */
async function savePhotosAbroad(owner: AbroadOwner, photos: number[]): Promise<MapPhoto[]> {
  const row = abroadPhotoRow(owner)
  const where = new URLSearchParams({
    'where[kind][equals]': row.kind,
    'where[key][equals]': row.key,
    depth: '0',
    limit: '1',
    'select[about]': 'true',
  })
  const found = await request<{ docs: { id: number; about?: string | null }[] }>(`/api/abroad-photos?${where}`, { cache: 'no-store' })
  const id = found.docs[0]?.id
  // With the last photo the row goes, unless the town's description is kept in it.
  if (photos.length === 0 && !found.docs[0]?.about) {
    if (id) await request<unknown>(`/api/abroad-photos/${id}`, { method: 'DELETE' })
    return []
  }
  // Depth 1, so the photos come back with their files.
  const doc = id
    ? await write<AbroadPhoto>('PATCH', `/api/abroad-photos/${id}?depth=1&select[photos]=true`, { photos })
    : await write<AbroadPhoto>('POST', '/api/abroad-photos?depth=1&select[photos]=true', { ...row, photos })
  return photosOf(doc)
}

export const api = {
  /** Who the visitor is, as the Registry has them; null when signed out. Throws when it can't be reached. */
  /** The account signed in, and the companies it keeps. */
  me: async (): Promise<{ user: unknown; keeps: number[] }> => {
    // /session answers a visitor who isn't signed in without starting Payload (src/app/(frontend)/session/route.ts).
    const body = await request<{ user?: unknown; keeps?: number[] }>('/session?keeps', { cache: 'no-store' })
    return { user: body.user ?? null, keeps: body.keeps ?? [] }
  },
  savePlace: async (id: number | null, data: PlaceInput): Promise<MapPlace> => {
    // Depth 1, so the saved place comes back with its photos' files.
    const doc = await (id
      ? write<Place>('PATCH', `/api/places/${id}?depth=1`, data)
      : write<Place>('POST', '/api/places?depth=1', data))
    return mapPlace(doc)!
  },
  /** A place's name, description and hours alone: what its owner may write. */
  savePlaceWords: async (id: number, data: { name: string; description: string; hours: string | null; wares: Ware[]; company: number | null; underConstruction: boolean }): Promise<MapPlace> =>
    mapPlace(await write<Place>('PATCH', `/api/places/${id}?depth=1`, data))!,
  /** Whether a place is under construction, alone: what its page changes in one press. */
  savePlaceBuilding: async (id: number, underConstruction: boolean): Promise<MapPlace> =>
    mapPlace(await write<Place>('PATCH', `/api/places/${id}?depth=1`, { underConstruction }))!,
  /** The asker's own registered companies, for a place's editor (src/app/(frontend)/business/act/route.ts); none for a visitor. */
  ownCompanies: async (): Promise<{ id: number; name: string }[]> =>
    (await request<{ companies?: { id: number; name: string }[] }>('/business/act', { cache: 'no-store' })).companies ?? [],
  /**
   * Uploads a photo for a place, with its alt text, and gives it back as the
   * map shows it. Send it small: a function takes at most 4.5 MB, so the
   * editor scales a photo down in the browser first.
   */
  uploadPhoto: async (file: Blob, filename: string, alt: string): Promise<MapPhoto> => {
    const form = new FormData()
    form.append('file', file, filename)
    form.append('_payload', JSON.stringify({ alt }))
    let response: Response
    try {
      response = await fetch('/api/media?depth=0', { method: 'POST', credentials: 'include', body: form })
    } catch {
      throw new ApiError(UNREACHABLE, 0)
    }
    if (!response.ok) throw await errorOf(response)
    const body = (await response.json().catch(() => null)) as { doc?: Media } | null
    const photo = body?.doc ? mapPhoto(body.doc) : null
    if (!photo) throw new ApiError('The photo was saved, but not as an image the map can show.', 0)
    return photo
  },
  saveRoad: async (id: number | null, data: RoadInput): Promise<MapRoad> => {
    const doc = await (id
      ? write<Road>('PATCH', `/api/roads/${id}?depth=0`, data)
      : write<Road>('POST', '/api/roads?depth=0', data))
    return mapRoad(doc)!
  },
  saveEvent: async (id: number | null, data: EventInput): Promise<MapEvent> => {
    const doc = await (id
      ? write<Event>('PATCH', `/api/events/${id}?depth=0`, data)
      : write<Event>('POST', '/api/events?depth=0', data))
    return mapEvent(doc)!
  },
  saveView: async (id: number | null, data: ViewInput): Promise<MapViewData> => {
    const doc = await (id
      ? write<MapView>('PATCH', `/api/map-views/${id}?depth=0`, data)
      : write<MapView>('POST', '/api/map-views?depth=0', data))
    return mapView(doc)!
  },
  /**
   * Sets Azania's stance toward a nation ('neutral' takes it off the list),
   * for admins and diplomats; resolves to the whole diplomacy as it now stands.
   */
  saveStance: async (nation: string, stance: Stance | 'neutral', note: string, statement?: number | null): Promise<Relation[]> => {
    const body = await request<{ relations: Relation[] }>('/maps/diplomacy', {
      method: 'POST',
      body: JSON.stringify({ nation, stance, note, statement }),
    })
    return body.relations
  },
  /** The Gazette's latest published articles, those with these words in the title when given: what may be a stance's official statement. */
  officialStatements: async (words = ''): Promise<{ id: number; title: string; publishedAt: string | null }[]> => {
    const query = new URLSearchParams({
      'where[and][0][design][equals]': 'gazette',
      'where[and][1][_status][equals]': 'published',
      ...(words.trim() ? { 'where[and][2][title][like]': words.trim() } : {}),
      'select[title]': 'true',
      'select[publishedAt]': 'true',
      sort: '-publishedAt',
      limit: '12',
      depth: '0',
    })
    const body = await request<{ docs: { id: number; title: string; publishedAt?: string | null }[] }>(`/api/articles?${query}`)
    return body.docs.map(({ id, title, publishedAt }) => ({ id, title, publishedAt: publishedAt ?? null }))
  },
  /** A town's description, in any nation (src/lib/describe.ts); resolves to it as kept. */
  saveAbout: async (town: Described, about: string): Promise<string | null> =>
    (await request<{ about: string | null }>('/maps/about', { method: 'POST', body: JSON.stringify({ town, about }) })).about,
  /**
   * Sets a town's photos, or the nation's, or those of a town or a nation
   * abroad, to these media (api.uploadPhoto), in order; resolves to them as
   * the map shows them. A town's are on the town; the nation's on the map's
   * settings, of which nothing else comes back (the rest is the admins');
   * those abroad on a row of their own (savePhotosAbroad).
   */
  savePhotos: async (owner: PhotoOwner, photos: number[]): Promise<MapPhoto[]> => {
    if (isAbroadOwner(owner)) return savePhotosAbroad(owner, photos)
    if (owner.kind === 'town') {
      // Depth 1, so the photos come back with their files.
      const doc = await write<Town>('PATCH', `/api/towns/${owner.id}?depth=1&select[photos]=true`, { photos })
      return photosOf(doc)
    }
    const body = await request<{ result?: AzaniaMap }>('/api/globals/azania-maps?depth=1&select[photos]=true', {
      method: 'POST',
      body: JSON.stringify({ photos }),
    })
    return photosOf(body.result)
  },
  /** A place, a road or an event goes in the trash, from which `restore` brings it back; a view is gone. */
  remove: (collection: 'places' | 'roads' | 'events' | 'map-views', id: number) =>
    collection === 'map-views'
      ? request<unknown>(`/api/${collection}/${id}`, { method: 'DELETE' })
      : write<unknown>('PATCH', `/api/${collection}/${id}?depth=0`, { deletedAt: new Date().toISOString() }),
  restore: (collection: 'places' | 'roads' | 'events', id: number) =>
    write<unknown>('PATCH', `/api/${collection}/${id}?depth=0&trash=true`, { deletedAt: null }),
  /** Whose place it is (src/lib/ownership.ts); resolves to how it now stands. */
  ownership: (place: number, act: 'ask' | 'withdraw' | 'release' | 'grant' | 'decline' | 'clear', whose?: Whose) =>
    request<Pick<MapPlace, 'owner' | 'ownerOutside' | 'ownerAsked' | 'company' | 'companyOwns' | 'companyAsked'>>('/maps/ownership', { method: 'POST', body: JSON.stringify({ place, act, ...whose }) }),
  /** Checking in at a place, and what the reader has said of it (src/maps/reviews.ts). */
  review: (place: number, act: ReviewAct, sent: Record<string, unknown> = {}) =>
    request<ReviewAnswer>(REVIEWS_ACT_PATH, { method: 'POST', body: JSON.stringify({ ...sent, place, act }) }),
  view: async (id: number): Promise<MapViewData | null> => {
    const doc = await request<MapView>(`/api/map-views/${id}?depth=0`)
    return mapView(doc)
  },
  myViews: async (userId: number | null): Promise<MapViewData[]> => {
    const where = userId ? `&where[createdBy][equals]=${userId}` : ''
    const body = await request<{ docs: MapView[] }>(
      `/api/map-views?depth=0&limit=50&sort=-updatedAt${where}`,
    )
    return body.docs.map(mapView).filter((view): view is MapViewData => view !== null)
  },
  articles: async (query: string): Promise<{ id: number; title: string }[]> => {
    const params = new URLSearchParams({
      depth: '0',
      limit: '8',
      'where[_status][equals]': 'published',
      'where[title][like]': query,
    })
    const body = await request<{ docs: { id: number; title: string }[] }>(`/api/articles?${params}`)
    return body.docs.map((doc) => ({ id: doc.id, title: doc.title }))
  },
}
