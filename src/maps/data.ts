import type { Statement } from './statements'
import type { Event, MapView, Media, Place, Road, Town } from '@/payload-types'
import { readWares, type CompanyMark, type Ware } from '@/business/rules'
import { actingNames, changeLevel, livesIn, mayAddPhotos, mayTakeAway, type TownPeople } from './standing'
import { cartographyOf, isStaff, mayDrawIn, mayorTowns, ownTowns, playerNames, type Cartography, type CartographyAccount } from './cartography'

import {
  boundsOf,
  isPoint,
  outlineToRing,
  pathLength,
  roadCourse,
  type Bounds,
  type Outline,
  type Point,
  type RoadShape,
} from './geo'
import { claimParts, mainBounds, spawnsFrom, type ClaimPart, type OutpostSpawn } from './claims'
import { parseLanes, type RoadLanes } from './lanes'
import { parseWidths, type WidthSpot } from './waters'
import { parseBuilt, type Stretch } from './works'
import { isAreaColour, type AreaColour } from './palette'
import type { MapName } from './source'
import { isPlaceCategory } from './icons'
import {
  drawingsProblem,
  isTownKind,
  ROAD_KINDS,
  type Drawing,
  type MapLayer,
  type PlaceCategory,
  type RoadKind,
  type Stance,
  type TownKind,
} from './registry'

/**
 * What the map in the browser works with: the collections' documents
 * trimmed to the fields the map draws and the panels name, in block
 * coordinates, with every relation reduced to an id. Built on the server
 * (src/lib/maps.ts) and passed to the client once; a few kilobytes for the
 * whole nation. Pure functions only, so the Map block's static renderer
 * can use the same shapes on the server.
 */

export type MapTown = {
  id: number
  name: string
  slug: string
  /** Towny's own id, which survives renames: how the rest of the world (src/maps/world.ts) knows the town is Azania's. Null for a town the map gave none. */
  townyId: string | null
  nation: string | null
  ruler: string | null
  residents: number
  /** The residents' names as Towny lists them, for telling Azanians apart among the players online; none for a site. */
  names: string[]
  chunks: number
  founded: string | null
  /** Towny's "Public Teleport": whether any player may `/t spawn` here; null when the map doesn't say. */
  publicSpawn: boolean | null
  /** The culture and religion its mayor chose in game; null when none is, and for a site. */
  culture: string | null
  religion: string | null
  /** A players' town, or a site the server runs and Azania holds (a quarry, a treasure ship): see isSite. */
  kind: TownKind
  /** A server site's terms as the map gives them; what it pays a day, in $; what a quarry produces. */
  site: { note: string | null; income: number | null; resource: string | null } | null
  home: Point | null
  claims: Outline[]
  /** Its outposts' spawns, as the map marks them; none until the map's next reading says. */
  outposts: OutpostSpawn[]
  /** Its claims told apart: the town itself, then its outposts, then any detached (src/maps/claims.ts). */
  parts: ClaimPart[]
  /** Of the claims, for culling. */
  bounds: Bounds | null
  /** Its photos, in their order, the first at the head of its page; none for most towns. */
  photos: MapPhoto[]
  /** When the record last changed; versions its link-preview card. Absent on a draft. */
  updatedAt?: string
}

/** The most photos a place, a town or the nation may have. */
export const PHOTOS_MAX = 6

/**
 * A photo, as the map shows it: the original's address and size,
 * and the smaller copies made on upload (Media → imageSizes), which the map
 * uses as they are, without Next's image optimisation (its monthly quota is
 * small on the free plan). `thumb` and `card` fall back to the original.
 */
export type MapPhoto = { id: number; alt: string; url: string; width: number | null; height: number | null; thumb: string; card: string; /** The player who added it, by their name in the game. */ addedBy: string | null }

/** Whose a place is, as it's said to the server (src/lib/ownership.ts): a player's by name, or a company's by id. */
export type Whose = { player: string } | { company: number }

/** Who added something, and the town holding it by Towny's id, in any nation (src/maps/standing.ts). */
export type Added = { addedBy: string | null; townKey: string | null }

export type MapPlace = Added & {
  /** When it's open, in its owner's words. */
  hours: string | null
  /** The player whose place it is, and one who says it's theirs and waits for the mayor. */
  owner: string | null
  /** The mayor named an owner from outside the town: theirs wherever they live. */
  ownerOutside: boolean
  ownerAsked: string | null
  /** The owner is `company`, by the mayor's word, and no player. */
  companyOwns: boolean
  /** The company `ownerAsked` says the place belongs to, by id; null when it's their own they mean. */
  companyAsked: number | null
  id: number
  name: string
  category: PlaceCategory
  description: string | null
  /** In their order; none for most places. */
  photos: MapPhoto[]
  /** The colour its outline is drawn in, chosen in its editor; null for its category's (palette.ts → AREA_COLOURS). */
  areaColour: AreaColour | null
  /** What's sold there, roughly; none for most places. */
  wares: Ware[]
  /** The company it belongs to, by id, among MapData's companies. */
  company: number | null
  /** Not finished yet, by whoever drew or owns it. */
  underConstruction: boolean
  point: Point
  y: number | null
  outline: Point[] | null
  town: number | null
  updatedAt?: string
}

export type MapRoad = Added & {
  id: number
  name: string | null
  kind: RoadKind
  /** The points as drawn; the course between them is `shape`'s (see roadPoints). */
  line: Point[]
  shape: RoadShape
  /** In a curved road, the points kept as sharp turns, by index. */
  corners: number[]
  /** Its cross-section as built, where one is set (src/maps/lanes.ts); else it's drawn by its class. */
  lanes: RoadLanes | null
  /** Under construction: the stretches that are done, in blocks along its course (works.ts); null once it's finished, as most are. */
  built: Stretch[] | null
  /** Under construction, and how far it goes isn't decided: nobody can say how much is left. */
  openEnded: boolean
  /** How wide a river or a canal is, at spots along its course (waters.ts); null for one drawn by its class. */
  widths: WidthSpot[] | null
  town: number | null
  updatedAt?: string
}

export type MapEvent = Added & {
  id: number
  title: string
  description: string | null
  startsAt: string
  endsAt: string | null
  point: Point
  place: number | null
  host: string | null
  article: number | null
  town: number | null
  updatedAt?: string
}

export type MapViewData = {
  id: number
  title: string
  centre: Point
  span: number
  aspect: MapView['aspect']
  map: MapName
  layers: MapLayer[]
  drawings: Drawing[]
  createdBy: number | null
}

export type MapData = {
  towns: MapTown[]
  places: MapPlace[]
  roads: MapRoad[]
  events: MapEvent[]
  /** Where Azania stands with other nations (Settings → Azania Maps); the rest are neutral. */
  relations: Relation[]
  /** The registered companies, in any nation (src/business/rules.ts). */
  companies: MapCompany[]
  /** Azania itself, as the map's front shows it. */
  nation: MapNation
}

/** A company, with the town it's at home in, by Towny's id. */
export type MapCompany = CompanyMark & { townKey: string | null }

/** Azania as the map's front shows it, beyond its towns: its photos (Settings → Azania Maps), in their order. */
export type MapNation = { photos: MapPhoto[] }

export const NO_NATION: MapNation = { photos: [] }

/** Azania's stance toward another Towny nation, by its name as the map spells it. */
export type Relation = { nation: string; stance: Stance; note: string | null; statement: Statement | null }

/** What the signed-in person may do on the map; null fields for a visitor. */
export type MapRights = {
  user: { id: number; name: string } | null
  /** Editors and admins. */
  staff: boolean
  /** Admins alone: they may give a place to a company nobody keeps. */
  admin: boolean
  /** Their cartography rank (src/maps/cartography.ts); staff are `world`. */
  rank: Cartography
  /** Anywhere on the map: the world rank, and staff. */
  anywhere: boolean
  /** Any of Azania's towns: the nation rank and up. */
  nation: boolean
  /** Their own towns, by id: mayorships, and from the town rank up the towns they live in. */
  towns: number[]
  /** The towns they are mayor of, of those. */
  mayorOf: number[]
  /** The names they play under, Java and Bedrock, as their account has them: whose residents they are, abroad (src/maps/photos.ts → standingAbroad). */
  playsAs: string[]
  /** The names they may add under by where they live; none when an admin keeps them from the map (src/maps/standing.ts). */
  actsAs: string[]
  /** The registered companies they keep, by id, whose places' words are theirs to write; none when kept from the map. */
  keeps: number[]
  /** Whether their photos may go on the map. */
  photos: boolean
  /** May draw map views for articles. */
  views: boolean
  /** May set Azania's stance toward other nations: admins and diplomats. */
  diplomacy: boolean
}

export const NO_RIGHTS: MapRights = {
  user: null,
  staff: false,
  admin: false,
  rank: 'none',
  anywhere: false,
  nation: false,
  towns: [],
  mayorOf: [],
  playsAs: [],
  actsAs: [],
  keeps: [],
  photos: false,
  views: false,
  diplomacy: false,
}

const idOf = (value: number | { id: number } | null | undefined): number | null =>
  value == null ? null : typeof value === 'number' ? value : value.id

/** Whether these rights may draw or change what lies in `town` (null: in none of Azania's towns), by the server's rule. */
export const mayEditIn = (rights: MapRights, town: number | null): boolean => mayDrawIn(rights.rank, rights.towns, town)

/** Whether they may add something in this town: by rank (`town`, Azania's id for it), or because they live there. */
export const mayAddHere = (rights: MapRights, town: number | null, people: TownPeople | null): boolean =>
  mayEditIn(rights, town) || livesIn(rights.actsAs, people)

/**
 * What they may do with something on the map, by the server's rules
 * (src/collections/maps/shared.ts): change all of it, or its words alone, or
 * nothing; and take it away. `people` is its town as the world has it (by
 * `townKey`), null for none. The mayor it was added under isn't public, so a
 * mayor is offered the change and the server has the last word.
 */
export function rightsOver(
  rights: MapRights,
  entry: Added & { town: number | null; owner?: string | null; ownerOutside?: boolean; company?: number | null; companyOwns?: boolean },
  people: TownPeople | null,
): { change: 'all' | 'words' | null; remove: boolean } {
  if (mayEditIn(rights, entry.town)) return { change: 'all', remove: true }
  const seen = {
    mine: rights.actsAs.some((name) => name === entry.addedBy),
    madeUnder: people?.ruler ?? null,
    owner: entry.owner ?? null,
    ownerOutside: entry.ownerOutside ?? false,
    keepsOwner: Boolean(entry.companyOwns && entry.company != null && rights.keeps.includes(entry.company)),
  }
  return { change: changeLevel(rights.actsAs, people, seen), remove: mayTakeAway(rights.actsAs, people, seen) }
}

/**
 * The visitor's rights on the map, worked out in the browser from their
 * own account (/session) and Azania's towns (for the ones they live in), by
 * the server's rule (src/access/maps.ts, src/maps/cartography.ts): staff
 * and the world rank draw anywhere, the nation rank in any of Azania's
 * towns, the town rank and mayors in their own; map views are for staff,
 * cartographers of the nation and up, and anyone granted a context to
 * write in; the diplomacy is for admins and diplomats; and the names they
 * play under say which towns abroad they live in, whose photos they may set
 * (src/maps/photos.ts → mayPictureAbroad). `keeps` is the companies they
 * keep, which /session says beside the account. The pages themselves
 * are cached for everyone alike, so this is the only thing about a visitor
 * the map needs.
 */
export function mapRightsOf(user: unknown, towns: Pick<MapTown, 'id' | 'names'>[] = [], keeps: readonly number[] = []): MapRights {
  const account = user as (CartographyAccount & {
    id?: number
    name?: string
    diplomat?: boolean | null
    mapBarred?: boolean | null
    contextAccess?: { context?: number | { id: number } | null; level?: string | null }[] | null
  }) | null
  if (!account || typeof account.id !== 'number') return NO_RIGHTS
  const rank = cartographyOf(account)
  const nation = rank === 'world' || rank === 'nation'
  const own = ownTowns(account, towns.map((town) => ({ id: town.id, residents: town.names })))
  const views = nation || (account.contextAccess ?? []).some((grant) => idOf(grant.context) !== null && Boolean(grant.level))
  const diplomacy = account.role === 'admin' || Boolean(account.diplomat)
  return {
    user: { id: account.id, name: account.name ?? '' },
    staff: isStaff(account),
    admin: account.role === 'admin',
    rank,
    anywhere: rank === 'world',
    nation,
    towns: own,
    mayorOf: mayorTowns(account),
    playsAs: playerNames(account),
    actsAs: actingNames(account),
    keeps: account.mapBarred ? [] : [...keeps],
    photos: mayAddPhotos(account),
    views,
    diplomacy,
  }
}

const pathOf = (value: unknown): Point[] | null =>
  Array.isArray(value) && value.length > 0 && value.every(isPoint) ? (value as Point[]) : null

const outlinesOf = (value: unknown): Outline[] =>
  Array.isArray(value)
    ? value.filter(
        (outline): outline is Outline =>
          Boolean(outline) &&
          Array.isArray((outline as Outline).x) &&
          Array.isArray((outline as Outline).z) &&
          (outline as Outline).x.length === (outline as Outline).z.length &&
          (outline as Outline).x.length > 2,
      )
    : []

/** Whether a town is a site the server runs (a quarry, a treasure ship), not a players' town. */
export const isSite = (town: Pick<MapTown, 'kind'>): boolean => town.kind !== 'town'

/** A culture or religion as a choice: some letters, not the map's crown for none. */
const chosen = (value: string | null | undefined): string | null => (value && /\p{L}/u.test(value) ? value.trim() : null)

/**
 * A town as the map shows it. Its photos come from the media documents it
 * carries (depth 1 and up), or from `photos`, the media looked up by id,
 * for a town read at depth 0.
 */
export function mapTown(town: Town, photos?: Map<number, MapPhoto>): MapTown {
  const claims = outlinesOf(town.claims)
  const kind = isTownKind(town.kind) ? town.kind : 'town'
  const home = isPoint([town.home?.x, town.home?.z])
    ? ([town.home!.x!, town.home!.z!] as Point)
    : null
  const outposts = spawnsFrom(town.outposts)
  return {
    id: town.id,
    name: town.name,
    slug: town.slug,
    // A town the map gave no id is keyed by its name ("name:…"), which no town of the world's matches.
    townyId: town.townyId && !town.townyId.startsWith('name:') ? town.townyId : null,
    nation: town.nation ?? null,
    ruler: town.ruler ?? null,
    residents: town.residentCount ?? 0,
    names:
      kind === 'town' && Array.isArray(town.residents)
        ? town.residents.filter((name): name is string => typeof name === 'string')
        : [],
    chunks: town.chunks ?? 0,
    founded: town.founded ?? null,
    publicSpawn: typeof town.publicSpawn === 'boolean' ? town.publicSpawn : null,
    // Stored before a site was known to have neither, or as the map's placeholders: only a players' town's choice counts.
    culture: kind === 'town' ? chosen(town.culture) : null,
    religion: kind === 'town' ? chosen(town.religion) : null,
    kind,
    site:
      kind === 'town'
        ? null
        : { note: town.siteNote ?? null, income: town.income ?? null, resource: town.resource ?? null },
    home,
    claims,
    outposts,
    parts: claimParts(claims, home, outposts, { site: kind !== 'town' }),
    bounds: boundsOf(claims.flatMap(outlineToRing)),
    photos: photosOf(town, photos),
    updatedAt: town.updatedAt,
  }
}

/** A media document as a photo; null for one that isn't an image or has no file. */
export function mapPhoto(media: Pick<Media, 'id' | 'alt' | 'url' | 'width' | 'height' | 'mimeType' | 'sizes' | 'addedBy'>): MapPhoto | null {
  if (!media.url || !media.mimeType?.startsWith('image/')) return null
  return {
    id: media.id,
    alt: media.alt ?? '',
    url: media.url,
    width: media.width ?? null,
    height: media.height ?? null,
    thumb: media.sizes?.thumbnail?.url || media.url,
    card: media.sizes?.card?.url || media.url,
    addedBy: media.addedBy ?? null,
  }
}

/** Whatever carries photos: a place, a town, the nation's settings; as ids (depth 0) or the media themselves. */
export type WithPhotos = { photos?: (number | Media | null)[] | null }

/** The ids of something's photos, in order, whether the document carries ids or the media themselves. */
export const photoIdsOf = (doc: WithPhotos | null | undefined): number[] =>
  (doc?.photos ?? []).map((photo) => (typeof photo === 'number' ? photo : photo?.id)).filter((id): id is number => typeof id === 'number')

/**
 * Something's photos as the map shows them, in order: from the media
 * documents it carries (read at depth 1 and up), or else looked up by id
 * in `found` (read at depth 0, the media in a query of their own). One
 * whose media is gone, or isn't an image, is left out.
 */
export function photosOf(doc: WithPhotos | null | undefined, found?: Map<number, MapPhoto>): MapPhoto[] {
  const carried = (doc?.photos ?? []).flatMap((photo) => (photo && typeof photo === 'object' ? [mapPhoto(photo)] : []))
  return (carried.length ? carried : photoIdsOf(doc).map((id) => found?.get(id) ?? null)).filter((photo): photo is MapPhoto => photo !== null)
}

const addedOf = (doc: { addedBy?: string | null; townKey?: string | null }): Added => ({ addedBy: doc.addedBy ?? null, townKey: doc.townKey ?? null })

/**
 * A place as the map shows it. Its photos come from the media documents it
 * carries (depth 1 and up), or from `photos`, the media looked up by id, for
 * a place read at depth 0.
 */
export function mapPlace(place: Place, photos?: Map<number, MapPhoto>): MapPlace | null {
  if (!isPoint([place.point?.x, place.point?.z])) return null
  return {
    id: place.id,
    name: place.name,
    category: isPlaceCategory(place.category) ? place.category : 'other',
    description: place.description ?? null,
    hours: place.hours ?? null,
    owner: place.owner ?? null,
    ownerOutside: place.ownerOutside === true,
    ownerAsked: place.ownerAsked ?? null,
    companyOwns: place.companyOwns === true && idOf(place.company) !== null,
    companyAsked: idOf(place.companyAsked),
    ...addedOf(place),
    photos: photosOf(place, photos),
    point: [place.point.x, place.point.z],
    y: typeof place.point.y === 'number' ? place.point.y : null,
    outline: pathOf(place.outline),
    areaColour: isAreaColour(place.areaColour) ? place.areaColour : null,
    wares: readWares(place.wares) ?? [],
    company: idOf(place.company),
    underConstruction: place.underConstruction === true,
    town: idOf(place.town),
    updatedAt: place.updatedAt,
  }
}

export function mapRoad(road: Road): MapRoad | null {
  const line = pathOf(road.line)
  if (!line || line.length < 2) return null
  return {
    id: road.id,
    name: road.name ?? null,
    kind: road.kind in ROAD_KINDS ? road.kind : 'street',
    line,
    shape: road.shape === 'curved' ? 'curved' : 'straight',
    corners: Array.isArray(road.corners)
      ? road.corners.filter((index): index is number => Number.isInteger(index))
      : [],
    lanes: parseLanes(road.lanes),
    built: parseBuilt(road.built),
    openEnded: road.openEnded === true && parseBuilt(road.built) !== null,
    widths: road.kind === 'canal' ? parseWidths(road.widths) : null,
    ...addedOf(road),
    town: idOf(road.town),
    updatedAt: road.updatedAt,
  }
}

/**
 * The course a road takes, as the map draws it and the server judges it
 * (src/maps/geo.ts → roadCourse): its own points when straight, a polyline
 * along the curve when curved.
 */
export const roadPoints = (road: Pick<MapRoad, 'line' | 'shape' | 'corners'>): Point[] =>
  roadCourse(road.line, road.shape, road.corners)

/** A road's length in blocks, along its course. */
export const roadLength = (road: Pick<MapRoad, 'line' | 'shape' | 'corners'>): number =>
  pathLength(roadPoints(road))

export function mapEvent(event: Event): MapEvent | null {
  if (!isPoint([event.point?.x, event.point?.z])) return null
  return {
    id: event.id,
    title: event.title,
    description: event.description ?? null,
    startsAt: event.startsAt,
    endsAt: event.endsAt ?? null,
    point: [event.point!.x!, event.point!.z!],
    place: idOf(event.place),
    host: event.host ?? null,
    article: idOf(event.article),
    ...addedOf(event),
    town: idOf(event.town),
    updatedAt: event.updatedAt,
  }
}

export function mapView(view: MapView): MapViewData | null {
  if (!isPoint([view.centre?.x, view.centre?.z])) return null
  return {
    id: view.id,
    title: view.title,
    centre: [view.centre.x, view.centre.z],
    span: view.span,
    aspect: view.aspect,
    map: 'flat',
    layers: view.layers ?? [],
    drawings:
      drawingsProblem(view.drawings) === null && Array.isArray(view.drawings)
        ? (view.drawings as Drawing[])
        : [],
    createdBy: idOf(view.createdBy),
  }
}

/** "Cape_Agulhas" as Towny spells it, "Cape Agulhas" as a reader says it. */
export const spoken = (name: string): string => name.replace(/_/g, ' ')

/** A town's centre: its home block, else the middle of the town itself, its outposts and what's detached left out. */
export const townCentre = (town: MapTown): Point | null => {
  if (town.home) return town.home
  const fit = townFit(town)
  return fit ? [(fit.minX + fit.maxX) / 2, (fit.minZ + fit.maxZ) / 2] : null
}

/**
 * The town itself, as against its outposts and any claims detached from
 * it: its main part's bounds (src/maps/claims.ts), what "fit to town" and
 * a look at the town frame; the whole town when it has no parts.
 */
export const townFit = (town: Pick<MapTown, 'parts' | 'bounds'>): Bounds | null => mainBounds(town.parts) ?? town.bounds

/** The claim of a town that holds its home block, if one does. */
export function homeClaim(town: MapTown): Outline | null {
  if (!town.home) return null
  const [hx, hz] = town.home
  return (
    town.claims.find((claim) => {
      const b = boundsOf(outlineToRing(claim))
      return b && hx >= b.minX && hx <= b.maxX && hz >= b.minZ && hz <= b.maxZ
    }) ?? null
  )
}

/**
 * The one claim of a town that holds its home block, where its name runs
 * along the edge from inside; the town itself (townFit) when the home
 * lies in none.
 */
export function homeClaimBounds(town: MapTown): Bounds | null {
  const holding = homeClaim(town)
  return holding ? boundsOf(outlineToRing(holding)) : townFit(town)
}

/**
 * Where the map opens: around the towns' homes, their outposts and
 * anything detached left out. Towns
 * far from the rest (a colony across the sea) are left out so the opening
 * view is the heartland rather than an ocean between two specks.
 */
export function heartland(towns: MapTown[]): Bounds | null {
  const homes = towns.map(townCentre).filter((point): point is Point => point !== null)
  if (homes.length === 0) return null
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted[Math.floor(sorted.length / 2)]
  }
  const mx = median(homes.map(([x]) => x))
  const mz = median(homes.map(([, z]) => z))
  const near = homes.filter(([x, z]) => Math.hypot(x - mx, z - mz) <= 4000)
  return boundsOf(near.length ? near : homes)
}

/**
 * The nation around a frame, for a map shown inside an article: towns whose
 * claims come near it and everything that stands within reach, so a reader
 * who pans a little finds the neighbourhood and the whole page carries no
 * more than it needs.
 */
export function around(data: MapData, bounds: Bounds, reach = 6): MapData {
  const dx = (bounds.maxX - bounds.minX) * reach
  const dz = (bounds.maxZ - bounds.minZ) * reach
  const area: Bounds = {
    minX: bounds.minX - dx,
    maxX: bounds.maxX + dx,
    minZ: bounds.minZ - dz,
    maxZ: bounds.maxZ + dz,
  }
  const inside = ([x, z]: Point) => x >= area.minX && x <= area.maxX && z >= area.minZ && z <= area.maxZ
  const touches = (b: Bounds | null) =>
    b !== null && b.minX <= area.maxX && b.maxX >= area.minX && b.minZ <= area.maxZ && b.maxZ >= area.minZ
  return {
    towns: data.towns.filter((town) => touches(town.bounds)),
    places: data.places.filter((place) => inside(place.point)),
    roads: data.roads.filter((road) => touches(boundsOf(road.line))),
    events: data.events.filter((event) => inside(event.point)),
    relations: data.relations,
    companies: data.companies,
    nation: data.nation,
  }
}
