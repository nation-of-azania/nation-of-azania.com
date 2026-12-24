import type { Payload, Where } from 'payload'

import { idOf } from '@/access/press'
import { worldTowns, type StandingTown } from '@/access/standing'
import { abroadOf, homeNationOf, worldSlug } from '@/maps/abroad'
import { livesAmong, mayDrawIn, playerNames, type CartographyAccount } from '@/maps/cartography'
import { claimParts, mainBounds, spawnsFrom, type OutpostSpawn } from '@/maps/claims'
import { mapRightsOf, spoken, type MapRights } from '@/maps/data'
import { blockToPixel, isPoint, pixelToBlock, TILE_SIZE, type Outline, type Point } from '@/maps/geo'
import { isPlaceCategory } from '@/maps/icons'
import { PLACE_CATEGORIES, ROAD_KINDS, type PlaceCategory, type RoadKind } from '@/maps/registry'
import { dynmapTileUrl, MAPS, voidRows } from '@/maps/source'
import { ownerStanding, rulesIn, TRASH_DAYS, type TownPeople } from '@/maps/standing'
import { abroadHref, eventHref, nationHref, placeHref, roadHref, townHref } from '@/maps/url'
import { unpackWorld, type PackedWorld, type WorldTown } from '@/maps/world'
import type { Town, User } from '@/payload-types'

import { companiesKept } from './kept'
import { getWorld } from './world'

/**
 * What /account says of the person signed in, on the server alone: where
 * each of the names they play under lives, what they may do on the map, and
 * what they've drawn there. Only ever about them: it's read with the Local
 * API, past the access rules, so every query names their own id or their
 * own names, and nothing of anyone else's account is asked for.
 *
 * Towns are looked for in two steps, the cheap one first. Azania's own are
 * in the database, and are read with the page. Only a name that isn't in
 * one of them is looked for in the world, which the server holds as one
 * parse of the Rulercraft map's 5 MB marker file (src/lib/world.ts) shared
 * with the map's own pages, or, while the map is down, as last saved
 * (Map snapshot): the page streams that part in, so it never waits on it.
 * Someone with no name on record costs neither.
 */

/** A picture of a town: the ground its claims lie on, as the Rulercraft map draws it, and their outline. In blocks. */
export type TownView = {
  box: { x: number; z: number; width: number; height: number }
  /** Straight from the Rulercraft map to the browser, as the map's own tiles are: they cost the site nothing. */
  tiles: { href: string; x: number; z: number; size: number }[]
  /** Its claims, as one SVG path. */
  claims: string
  /** Its nation's colour on the Rulercraft map; null for Azania's own, drawn in the site's saffron. */
  colour: string | null
}

export type HomeTown = {
  id: string
  name: string
  href: string
  nation: { name: string; href: string | null } | null
  /** One of Azania's own. */
  azanian: boolean
  /** Its nation's capital, as far as the reading says. */
  capital: boolean
  /** This name rules it, by Towny. */
  rules: boolean
  residents: number
  view: TownView | null
}

/** Where a name lives: in a town, in none, or nobody can say while the map is down. */
export type Home = { kind: 'town'; town: HomeTown } | { kind: 'none' } | { kind: 'unknown' }

/** Homes by name, and when the map they were read from was drawn, if that was a while ago. */
export type Homes = { homes: Map<string, Home>; asOf: number | null }

export type Player = {
  names: string[]
  /** The homes the database knows of: Azania's towns. A name missing here is to be looked for in the world. */
  homes: Map<string, Home>
  /** What they may do on the map, by its own rules. */
  rights: MapRights
  /** The towns of Azania they may draw in by their own standing. */
  drawsIn: { name: string; href: string }[]
  /** The towns they are mayor of here, whose descriptions they write. */
  mayorOf: { name: string; href: string }[]
  /** Azania's own towns by Towny id, to leave out of the world. */
  ours: string[]
  /** False when the database couldn't say. */
  known: boolean
}

const sameName = (a: string | null | undefined, b: string): boolean => a?.trim().toLowerCase() === b.trim().toLowerCase()

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string') : []

const outlines = (value: unknown): Outline[] =>
  Array.isArray(value)
    ? value.filter(
        (outline): outline is Outline =>
          Array.isArray(outline?.x) && Array.isArray(outline?.z) && outline.x.length === outline.z.length && outline.x.length > 2,
      )
    : []

/** How wide a town's picture is for its height. The page crops it to the room it has, so what matters stays in the middle. */
const VIEW_RATIO = 2.2
/** The least ground a picture shows, in blocks from top to bottom, so a town of one chunk still has surroundings. */
const VIEW_LEAST = 160

/** The picture of a town: its main part in the middle, an outpost across the sea left out of the frame. */
function viewOf(claims: Outline[], home: Point | null, outposts: OutpostSpawn[], colour: string | null): TownView | null {
  const bounds = mainBounds(claimParts(claims, home, outposts))
  if (!bounds) return null
  const height = Math.round(
    Math.max(VIEW_LEAST, (bounds.maxZ - bounds.minZ) / 0.55, (bounds.maxX - bounds.minX) / (0.5 * VIEW_RATIO)),
  )
  const width = Math.round(height * VIEW_RATIO)
  const x = Math.round((bounds.minX + bounds.maxX - width) / 2)
  const z = Math.round((bounds.minZ + bounds.maxZ - height) / 2)

  // The level whose pixels come out about one to one at the size it's shown: some twenty small tiles.
  const level = Math.min(MAPS.flat.maxLevel, Math.max(0, Math.round(Math.log2(height / 110))))
  const from = blockToPixel(x, z, level)
  const to = blockToPixel(x + width, z + height, level)
  const size = pixelToBlock(TILE_SIZE, 0, level).x
  const tiles: TownView['tiles'] = []
  for (let row = Math.floor(from.py / TILE_SIZE); row * TILE_SIZE < to.py; row++) {
    const drawn = voidRows(level, row)
    if (drawn.from >= drawn.to) continue
    for (let column = Math.floor(from.px / TILE_SIZE); column * TILE_SIZE < to.px; column++) {
      const corner = pixelToBlock(column * TILE_SIZE, row * TILE_SIZE, level)
      tiles.push({ href: dynmapTileUrl('flat', level, column, row), x: corner.x, z: corner.z, size })
    }
  }
  return {
    box: { x, z, width, height },
    tiles,
    claims: claims.map((claim) => `M${claim.x.map((cx, i) => `${Math.round(cx)} ${Math.round(claim.z[i])}`).join('L')}Z`).join(''),
    colour: colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour : null,
  }
}

/** Who they are on the map, from the database alone: quick enough for the page to wait on. */
export async function getPlayer(payload: Payload, user: User): Promise<Player> {
  const account = user as CartographyAccount
  const names = playerNames(account)
  const homes = new Map<string, Home>()
  try {
    const { docs: towns } = await payload.find({
      collection: 'towns',
      where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
      select: { name: true, slug: true, townyId: true, nation: true, ruler: true, residents: true, residentCount: true },
      limit: 0,
      depth: 0,
      pagination: false,
    })
    const nation = homeNationOf(towns.map((town) => ({ nation: town.nation ?? null })))
    const found = names.flatMap((name) => {
      const town = towns.find((each) => livesAmong(name, strings(each.residents)))
      return town ? [{ name, town }] : []
    })
    // The claims, of the towns they live in alone.
    const drawn = new Map<number, Pick<Town, 'claims' | 'home' | 'outposts'>>()
    if (found.length > 0) {
      const { docs } = await payload.find({
        collection: 'towns',
        where: { id: { in: [...new Set(found.map(({ town }) => town.id))] } },
        select: { claims: true, home: true, outposts: true },
        limit: found.length,
        depth: 0,
        pagination: false,
      })
      for (const doc of docs) drawn.set(doc.id, doc)
    }
    for (const { name, town } of found) {
      const ground = drawn.get(town.id)
      const spot = [ground?.home?.x, ground?.home?.z]
      homes.set(name, {
        kind: 'town',
        town: {
          id: String(town.id),
          name: spoken(town.name),
          href: townHref(town.slug),
          // A town listed by name may sit in a nation all of its own, which has no page.
          nation: town.nation
            ? { name: spoken(town.nation), href: town.nation === nation ? nationHref(worldSlug(town.nation)) : null }
            : null,
          azanian: true,
          capital: false,
          rules: sameName(town.ruler, name),
          residents: town.residentCount ?? 0,
          view: ground ? viewOf(outlines(ground.claims), isPoint(spot) ? spot : null, spawnsFrom(ground.outposts), null) : null,
        },
      })
    }
    const rights = mapRightsOf(user, towns.map((town) => ({ id: town.id, names: strings(town.residents) })))
    const named = (ids: number[]) =>
      towns.filter((town) => ids.includes(town.id)).map((town) => ({ name: spoken(town.name), href: townHref(town.slug) }))
    return {
      names,
      homes,
      rights,
      drawsIn: named(rights.towns),
      mayorOf: named(rights.mayorOf),
      ours: towns.map((town) => town.townyId).filter((id): id is string => Boolean(id)),
      known: true,
    }
  } catch {
    return { names, homes, rights: mapRightsOf(user), drawsIn: [], mayorOf: [], ours: [], known: false }
  }
}

/** The names still to be looked for in the world: none when every one lives in Azania. */
export const unplaced = (player: Player): string[] => player.names.filter((name) => !player.homes.has(name))

const isPacked = (value: unknown): value is PackedWorld =>
  Boolean(value) && Array.isArray((value as PackedWorld).towns) && Array.isArray((value as PackedWorld).nations)

/** A reading older than this is said to be old: the world is read every half an hour. */
const OLD_MS = 75 * 60 * 1000

/**
 * Where the names Azania's towns don't have live: the world as the server
 * holds it, else as last saved, as whose photos they may set is decided
 * (src/access/abroad.ts → townsFor). Never throws: when neither can be
 * had, every name's home is unknown.
 */
export async function findAbroad(payload: Payload, names: string[], ours: string[]): Promise<Homes> {
  const homes = new Map<string, Home>()
  if (names.length === 0) return { homes, asOf: null }
  try {
    const live = await getWorld()
    const saved = live ? null : (await payload.findGlobal({ slug: 'map-snapshot', depth: 0, select: { world: true } })).world
    const world = live ?? (isPacked(saved) ? saved : null)
    if (!world) throw new Error('No reading of the world')

    const own = new Set(ours)
    const found = names.map((name) => ({
      name,
      at: (world.towns as Pick<WorldTown, 'id' | 'people'>[]).findIndex(
        (town) => !(town.id && own.has(town.id)) && livesAmong(name, town.people ?? []),
      ),
    }))
    // Addresses as the map gives them, two towns of one name told apart; the claims, the bulk of the world, left out.
    const abroad = found.some(({ at }) => at >= 0)
      ? abroadOf(
          { ...world, towns: world.towns.map((town) => ({ ...town, claims: [], outposts: [] })) } as Parameters<typeof abroadOf>[0],
          ours.map((townyId) => ({ townyId })),
        )
      : null
    for (const { name, at } of found) {
      const town: WorldTown | null =
        at < 0 ? null : live ? live.towns[at] : unpackWorld({ ...(saved as PackedWorld), towns: [(saved as PackedWorld).towns[at]] }).towns[0]
      const placed = town && abroad?.towns.find((each) => (town.id ? each.id === town.id : each.name === town.name))
      if (!town || !placed) {
        homes.set(name, { kind: 'none' })
        continue
      }
      homes.set(name, {
        kind: 'town',
        town: {
          id: town.id ?? town.name,
          name: spoken(town.name),
          href: abroadHref(placed.slug),
          nation: town.nation ? { name: spoken(town.nation), href: nationHref(worldSlug(town.nation)) } : null,
          azanian: false,
          capital: town.capital,
          rules: sameName(town.ruler, name),
          residents: town.residents,
          view: viewOf(town.claims, town.home, town.outposts, town.colour),
        },
      })
    }
    return { homes, asOf: Date.now() - world.at > OLD_MS ? world.at : null }
  } catch {
    for (const name of names) homes.set(name, { kind: 'unknown' })
    return { homes, asOf: null }
  }
}

/** Something they drew on the map. */
export type Drawn = {
  key: string
  kind: 'place' | 'road' | 'event'
  /** A place's category, for its icon. */
  category: PlaceCategory | null
  /** What it is, in a word or two: "Café", "Street", "Event". */
  what: string
  name: string
  href: string
  town: string | null
  /** Towny's id of its town, when that's none of Azania's: its name comes with the world (townNames). */
  townKey: string | null
  createdAt: string
}

/** `count` is everything they drew; `items` the newest of it. Null when the database couldn't say. */
export type DrawnList = { count: number; items: Drawn[] } | null

/** The most of each kind that's listed. */
const DRAWN_MOST = 100

/**
 * The places, roads and events they drew, newest first. Who drew a thing is
 * for staff to read (src/collections/maps/shared.ts → authorshipFields), so
 * this asks past the rules, for their own and nobody else's, and takes only
 * what the list shows.
 */
export async function getDrawn(payload: Payload, userId: number): Promise<DrawnList> {
  const mine = {
    where: { createdBy: { equals: userId } },
    sort: '-createdAt',
    limit: DRAWN_MOST,
    depth: 1,
    populate: { towns: { name: true } },
  } as const
  const townOf = (town: number | Town | null | undefined) => (town && typeof town === 'object' && town.name ? spoken(town.name) : null)
  try {
    const [places, roads, events] = await Promise.all([
      payload.find({ collection: 'places', ...mine, select: { name: true, category: true, town: true, createdAt: true, townKey: true } }),
      payload.find({ collection: 'roads', ...mine, select: { name: true, kind: true, town: true, createdAt: true, townKey: true } }),
      payload.find({ collection: 'events', ...mine, select: { title: true, town: true, createdAt: true, townKey: true } }),
    ])
    const items: Drawn[] = [
      ...places.docs.map((place): Drawn => {
        const category = isPlaceCategory(place.category) ? place.category : 'other'
        return {
          key: `place-${place.id}`,
          kind: 'place',
          category,
          what: PLACE_CATEGORIES[category].label,
          name: place.name,
          href: placeHref(place.id),
          town: townOf(place.town),
          townKey: place.townKey ?? null,
          createdAt: place.createdAt,
        }
      }),
      ...roads.docs.map((road): Drawn => ({
        key: `road-${road.id}`,
        kind: 'road',
        category: null,
        what: ROAD_KINDS[road.kind as RoadKind]?.label ?? 'Road',
        name: road.name?.trim() || 'Unnamed road',
        href: roadHref(road.id),
        town: townOf(road.town),
        townKey: road.townKey ?? null,
        createdAt: road.createdAt,
      })),
      ...events.docs.map((event): Drawn => ({
        key: `event-${event.id}`,
        kind: 'event',
        category: null,
        what: 'Event',
        name: event.title,
        href: eventHref(event.id),
        town: townOf(event.town),
        townKey: event.townKey ?? null,
        createdAt: event.createdAt,
      })),
    ]
    return {
      count: places.totalDocs + roads.totalDocs + events.totalDocs,
      items: items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    }
  } catch {
    return null
  }
}

/** The names of towns abroad, by Towny id, for what they drew there. Reads the world only when there's such a thing. */
export async function townNames(drawn: Drawn[]): Promise<Map<string, string>> {
  if (!drawn.some((item) => !item.town && item.townKey)) return new Map()
  const towns = await worldTowns({ context: {} }).catch(() => null)
  return new Map((towns ?? []).map((town) => [town.key, spoken(town.name)]))
}

/** Something of theirs, or that they took away, that can still be put back on the map. */
export type Trashed = {
  key: string
  collection: 'places' | 'roads' | 'events'
  id: number
  name: string
  what: string
  /** They took it away themselves. */
  byThem: boolean
  /** The server will let them put it back (src/collections/maps/shared.ts → placeOnMap). */
  mayRestore: boolean
  deletedAt: string
  /** When it's gone for good; null for what's kept. */
  goneAt: string | null
}

const TRASH_MOST = 24

/** What's been taken off the map of theirs, or by them, newest first. Null when the database couldn't say. */
export async function getTrashed(payload: Payload, user: User, rights: MapRights): Promise<Trashed[] | null> {
  const where: Where = { and: [{ deletedAt: { exists: true } }, { or: [{ createdBy: { equals: user.id } }, { deletedBy: { equals: user.id } }] }] }
  const theirs = {
    trash: true,
    where,
    sort: '-deletedAt',
    limit: TRASH_MOST,
    depth: 0,
  }
  const more = { town: true, createdBy: true, deletedBy: true, deletedAt: true, keepInTrash: true } as const
  const idOf = (value: unknown) => (typeof value === 'object' && value ? (value as { id?: unknown }).id : value)
  type Row = { id: number; town?: unknown; createdBy?: unknown; deletedBy?: unknown; deletedAt?: string | null; keepInTrash?: boolean | null }
  const trashed = (collection: Trashed['collection'], row: Row, name: string, what: string): Trashed => {
    const byThem = idOf(row.deletedBy) === user.id
    const town = idOf(row.town)
    const ranked = mayDrawIn(rights.rank, rights.towns, typeof town === 'number' ? town : null)
    const deletedAt = row.deletedAt ?? new Date().toISOString()
    return {
      key: `${collection}-${row.id}`,
      collection,
      id: row.id,
      name,
      what,
      byThem,
      mayRestore: ranked || byThem || (idOf(row.createdBy) === user.id && !row.keepInTrash),
      deletedAt,
      goneAt: row.keepInTrash ? null : new Date(Date.parse(deletedAt) + TRASH_DAYS * 86_400_000).toISOString(),
    }
  }
  try {
    const [places, roads, events] = await Promise.all([
      payload.find({ collection: 'places', ...theirs, select: { name: true, category: true, ...more } }),
      payload.find({ collection: 'roads', ...theirs, select: { name: true, kind: true, ...more } }),
      payload.find({ collection: 'events', ...theirs, select: { title: true, ...more } }),
    ])
    return [
      ...places.docs.map((row) => trashed('places', row, row.name, PLACE_CATEGORIES[isPlaceCategory(row.category) ? row.category : 'other'].label)),
      ...roads.docs.map((row) => trashed('roads', row, row.name?.trim() || 'Unnamed road', ROAD_KINDS[row.kind as RoadKind]?.label ?? 'Road')),
      ...events.docs.map((row) => trashed('events', row, row.title, 'Event')),
    ].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
  } catch {
    return null
  }
}

/** A place of theirs, or one somebody says is. */
export type Owned = {
  id: number
  name: string
  what: string
  category: PlaceCategory
  href: string
  town: string | null
  /** Whose it is, or who asks; null when a company they keep owns it. */
  player: string | null
  /** The company that owns it, or that whoever asks says does; null for a player's own. */
  company: string | null
  /** That company has left the register since it was asked for: no mayor can give it the place. */
  companyGone: boolean
  /** For a place that's theirs: whether it still is (src/maps/standing.ts → ownerStanding). */
  standing: 'owner' | 'former' | 'unknown'
}

/** Places they own, or a company they keep does; ones they've said are theirs; and, for a mayor, what residents ask of them. */
export type Holdings = { owned: Owned[]; asked: Owned[]; answers: Owned[]; mayor: boolean; known: boolean }

const OWNED_MOST = 60

/**
 * Whose places are whose, as far as it concerns them (src/lib/ownership.ts).
 * Everyone may see on the map who owns a place and who has asked; this only
 * gathers theirs. Azania's towns are read from the database, and the world
 * only for a name, or a place, that isn't in one of them.
 */
export async function getHoldings(payload: Payload, player: Player): Promise<Holdings> {
  const none: Holdings = { owned: [], asked: [], answers: [], mayor: false, known: true }
  const { names } = player
  const me = player.rights.user?.id
  if (names.length === 0 || me === undefined) return none
  try {
    const isTheirs = (name: string | null | undefined): name is string => Boolean(name) && livesAmong(name!, names)
    const read = (where: Where) =>
      payload.find({
        collection: 'places',
        where,
        select: { name: true, category: true, townKey: true, owner: true, ownerOutside: true, ownerAsked: true, company: true, companyOwns: true, companyAsked: true },
        sort: 'name',
        limit: OWNED_MOST,
        depth: 0,
      })
    const kept = new Map((await companiesKept(payload, me)).map(({ id, name }) => [id, name]))
    const [{ docs: mine }, { docs: ours }] = await Promise.all([
      // `like` finds a name in any case, and in longer ones too, which are left out below.
      read({
        or: [
          ...names.flatMap((name): Where[] => [{ owner: { like: name } }, { ownerAsked: { like: name } }]),
          ...(kept.size ? [{ and: [{ companyOwns: { equals: true } }, { company: { in: [...kept.keys()] } }] }] : []),
        ],
      }),
      payload.find({
        collection: 'towns',
        where: { and: [{ azanian: { equals: true } }, { present: { equals: true } }] },
        select: { name: true, townyId: true, ruler: true, residents: true },
        limit: 0,
        pagination: false,
        depth: 0,
      }),
    ])
    const towns = new Map<string, Pick<StandingTown, 'name'> & TownPeople>()
    for (const town of ours) if (town.townyId) towns.set(town.townyId, { name: town.name, ruler: town.ruler ?? null, people: strings(town.residents) })
    /** The company of theirs that owns a place; null for none. */
    const keptOwner = (place: (typeof mine)[number]) => (place.companyOwns ? (kept.get(idOf(place.company) ?? -1) ?? null) : null)
    const theirs = mine.filter((place) => isTheirs(place.owner) || isTheirs(place.ownerAsked) || keptOwner(place) !== null)
    let known = true
    if (unplaced(player).length > 0 || theirs.some(({ townKey }) => townKey && !towns.has(townKey))) {
      const world = await worldTowns({ context: {} }).catch(() => null)
      known = world !== null
      for (const town of world ?? []) if (!towns.has(town.key)) towns.set(town.key, town)
    }

    const acting = player.rights.actsAs
    const ruled = [...towns].filter(([, town]) => rulesIn(acting, town)).map(([key]) => key)
    const asks = ruled.length ? (await read({ and: [{ townKey: { in: ruled } }, { ownerAsked: { exists: true } }] })).docs : []

    // The companies asked for by others, or handed on since: their names, only when there are any.
    const askedFor = [...theirs, ...asks].flatMap((place) => (place.ownerAsked ? (idOf(place.companyAsked) ?? []) : [])).filter((id) => !kept.has(id))
    const others = askedFor.length
      ? (await payload.find({ collection: 'companies', where: { id: { in: askedFor } }, select: { name: true, state: true }, limit: 0, pagination: false, depth: 0 })).docs
      : []
    const companyNames = new Map([...kept, ...others.map(({ id, name }) => [id, name] as const)])
    const gone = new Set(others.flatMap(({ id, state }) => (state === 'registered' ? [] : [id])))

    const entry = (place: (typeof mine)[number], player: string | null, company: string | null, outside = false): Owned => {
      const town = place.townKey ? towns.get(place.townKey) : null
      const category = isPlaceCategory(place.category) ? place.category : 'other'
      // A company is wherever it is: only the town's end is the end of what it owns there.
      const standing = ownerStanding(company ?? player, town ?? (known ? null : undefined), outside || company !== null)
      return {
        id: place.id,
        name: place.name,
        what: PLACE_CATEGORIES[category].label,
        category,
        href: placeHref(place.id),
        town: town ? spoken(town.name) : null,
        player,
        company,
        companyGone: player !== null && company !== null && gone.has(idOf(place.companyAsked) ?? -1),
        standing: standing === 'none' ? 'unknown' : standing,
      }
    }
    const ask = (place: (typeof mine)[number], player: string) => entry(place, player, companyNames.get(idOf(place.companyAsked) ?? -1) ?? null)
    return {
      owned: theirs.flatMap((place) => {
        const company = keptOwner(place)
        if (company !== null) return [entry(place, null, company)]
        return isTheirs(place.owner) ? [entry(place, place.owner, null, place.ownerOutside === true)] : []
      }),
      asked: theirs.flatMap((place) => (isTheirs(place.ownerAsked) ? [ask(place, place.ownerAsked)] : [])),
      // Someone who has moved away since can't be given it, but the ask can still be turned down.
      answers: asks.flatMap((place) => (place.ownerAsked && !isTheirs(place.ownerAsked) ? [ask(place, place.ownerAsked)] : [])),
      mayor: ruled.length > 0,
      known,
    }
  } catch {
    return { ...none, known: false }
  }
}
