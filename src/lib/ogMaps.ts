import type { CardByline, MapCard, MapFact, MapPicture, MapSubject } from '@/components/og/model'
import { MAP_PICTURE } from '@/components/og/tokens'
import { formatDate, playerAvatar } from '@/components/site/format'
import {
  heartland,
  townFit,
  isSite,
  spoken,
  townCentre,
  type MapData,
  type MapEvent,
  type MapPlace,
  type MapRoad,
  type MapTown,
} from '@/maps/data'
import { abroadNationPage, abroadOf, abroadTownPage, homeNationOf, sameNation, worldSlug, type AbroadNation, type AbroadTown } from '@/maps/abroad'
import { boundsOf, roadCourse, pathLength, type Bounds, type Outline, type Point } from '@/maps/geo'
import { ICONS } from '@/maps/icons'
import { showing } from '@/maps/crowd'
import { AREA_COLOURS, GROUND, GROUP_COLOURS, ROAD_STYLES, zoomForPixelsPerBlock } from '@/maps/palette'
import { PLACE_CATEGORIES, ROAD_KINDS } from '@/maps/registry'
import {
  holdingsOf,
  incomeWords,
  isSiteKind,
  resourceWords,
  settlements,
  SITE_GLYPHS,
  siteFacts,
  siteInk,
  siteTerms,
  siteTitle,
  type SiteFacts,
} from '@/maps/sites'
import { compassFrom, spawnCommand, spawnRoute } from '@/maps/spawn'
import { eventPhase } from '@/maps/time'
import { isServerKind, SERVER_GLYPHS, SERVER_INKS, SERVER_WORDS, serverAbout } from '@/maps/trading'
import { clampSpan } from '@/maps/view'
import { courseWorks } from '@/maps/works'

import { renderClip, type ClipCourse, type ClipMark } from './dynmap'
import { findEvent, findPlace, findRoad, findTown, getMapData } from './maps'
import type { Loaded, Pictures } from './og'
import { worldReading } from './snapshot'

/**
 * The link-preview card of a page of Azania Maps (src/components/og/maps.tsx):
 * the whole world for /maps, a nation's heartland for its page, and for a town
 * (Azania's or abroad), a held site, a place, a
 * road or an event, a clipping of the map framed on it, drawn by renderClip
 * with the thing on it the way the map draws it — claims outlined (a site's
 * in gold), roads in their class's style, pins and site marks with their
 * glyphs — and its particulars beside. The clipping is fetched here like any
 * other card picture: when the Rulercraft map isn't answering the card is
 * drawn without it, and marked incomplete so the route caches it only
 * briefly.
 */

/** How much ground to leave around the thing, as a share of its extent. */
const MARGIN = { town: 0.3, place: 1.2, road: 0.22, nation: 0.1 }

/** The narrowest a frame gets, in blocks across: enough ground to tell where the thing is. */
const MIN_SPAN = { town: 320, place: 180, road: 220, event: 240, nation: 2400 }

/** The pennant on the 24 grid, as EventsLayer draws it (src/components/maps/layers). */
const PENNANT = { d: 'M7 3v18M7 4h10l-3 4 3 4H7', fill: false }

export async function loadMapCard(segments: string[], pictures: Pictures): Promise<Loaded | null> {
  const data = await getMapData()
  const [kind, raw] = segments
  if (!kind) return worldCard(data, pictures)
  if (kind === 'nation' && raw) {
    const home = homeNationOf(data.towns)
    return home && worldSlug(home) === raw ? nation(data, pictures) : nationAbroadCard(data, raw, pictures)
  }
  if (kind === 'abroad' && raw) return townAbroadCard(data, raw, pictures)
  if (kind === 'town' && raw) {
    const town = findTown(data, raw)
    if (!town) return null
    const site = siteFacts(town)
    return site ? siteCard(data, town, site, pictures) : townCard(data, town, pictures)
  }
  const id = raw && /^\d{1,9}$/.test(raw) ? Number(raw) : null
  if (id == null) return null
  switch (kind) {
    case 'place': {
      const place = findPlace(data, id)
      return place ? placeCard(data, place, pictures) : null
    }
    case 'road': {
      const road = findRoad(data, id)
      return road ? roadCard(data, road, pictures) : null
    }
    case 'event': {
      const event = findEvent(data, id)
      return event ? eventCard(data, event, pictures) : null
    }
    default:
      return null
  }
}

// ── The picture ─────────────────────────────────────────────────────────────

type Frame = {
  centre: Point
  span: number
  outlines?: Outline[]
  colour?: string
  /** Other nations' ground under it, each in its own colour. */
  areas?: { outlines: Outline[]; colour: string }[]
  /** The names to set, the first of them first; Azania's towns unless given. */
  names?: Name[]
  courses?: ClipCourse[]
  marks?: ClipMark[]
  /** The thing the card is about: no town's name is set over it. */
  clear?: Point
}

/** A name to set over the picture at a block, where no earlier one stands. */
type Name = { id: string | number; at: Point | null; text: string; site?: boolean; nation?: boolean }

/** Azania's towns' names: the biggest of them first, the held sites after. */
const ownNames = (data: MapData): Name[] =>
  [...data.towns]
    .sort((a, b) => Number(isSite(a)) - Number(isSite(b)) || b.residents - a.residents)
    .map((town) => ({ id: town.id, at: town.home, text: town.name, site: isSite(town) }))

/** The span that fits `bounds` in the picture with a margin around it, never narrower than `min`. */
function fitSpan(bounds: Bounds, margin: number, min: number): number {
  const width = Math.max(1, bounds.maxX - bounds.minX)
  const height = Math.max(1, bounds.maxZ - bounds.minZ)
  const ppb = Math.min(MAP_PICTURE.width / width, MAP_PICTURE.height / height) / (1 + 2 * margin)
  return clampSpan(Math.max(min, MAP_PICTURE.width / ppb))
}

const centreOf = (bounds: Bounds): Point => [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2]

/** The frame's extent in blocks, from the picture's size and the span. */
function extent(centre: Point, span: number): Bounds {
  const tall = (span * MAP_PICTURE.height) / MAP_PICTURE.width
  return { minX: centre[0] - span / 2, maxX: centre[0] + span / 2, minZ: centre[1] - tall / 2, maxZ: centre[1] + tall / 2 }
}

const within = (bounds: Bounds, [x, z]: Point): boolean =>
  x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ

const touches = (a: Bounds | null, b: Bounds): boolean =>
  a !== null && a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ

/** The roads the frame shows, as the map styles them; `pick` is the road the card is about. */
function roadsIn(data: MapData, bounds: Bounds, pick: MapRoad | null): ClipCourse[] {
  return data.roads
    .filter((road) => touches(boundsOf(road.line), bounds))
    .flatMap((road) => {
      const style = { ...ROAD_STYLES[road.kind], halo: road.id === pick?.id ? GROUND.saffron : null }
      // One under construction: the stretches that are done as the road, those still open in its dashes.
      const { done, open } = courseWorks(roadCourse(road.line, road.shape, road.corners), road.built)
      return [...open.map((points) => ({ ...style, points, open: true })), ...done.map((points) => ({ ...style, points }))]
    })
}

const placeColour = (place: MapPlace) => GROUP_COLOURS[PLACE_CATEGORIES[place.category].group]

/** The places the frame shows as pins, those with room for one as the map itself has it (src/maps/crowd.ts); `pick` is drawn larger. */
function placesIn(data: MapData, bounds: Bounds, pick: MapPlace | null): ClipMark[] {
  const zoom = zoomForPixelsPerBlock(MAP_PICTURE.width / (bounds.maxX - bounds.minX))
  return showing(data.places, data.places, { picked: pick ? new Set([pick.id]) : undefined })
    .filter(({ place, from }) => from <= zoom && within(bounds, place.point))
    .map(({ place }) => ({
      x: place.point[0],
      z: place.point[1],
      // One under construction is its pin in outline, as the map draws it.
      ...(place.underConstruction ? { colour: GROUND.whitewash, ink: placeColour(place), dashed: true } : { colour: placeColour(place) }),
      radius: place.id === pick?.id ? 16 : 10,
      glyph: ICONS[place.category],
    }))
}

/** The held sites the frame shows, as the map marks them: a gold-rimmed disc with the kind's glyph in its ink; `pick` is drawn larger. */
function sitesIn(data: MapData, bounds: Bounds, pick: MapTown | null): ClipMark[] {
  return data.towns
    .filter((town) => isSite(town) && town.home && within(bounds, town.home))
    .map((town) => {
      const facts = siteFacts(town)!
      return {
        x: town.home![0],
        z: town.home![1],
        colour: GROUND.whitewash,
        ring: GROUND.saffronDeep,
        ink: siteInk(facts),
        radius: town.id === pick?.id ? 16 : 12,
        glyph: SITE_GLYPHS[facts.kind as keyof typeof SITE_GLYPHS] ?? SITE_GLYPHS.site,
      }
    })
}

/**
 * The clipping, with the towns' names set over it at their home blocks
 * (the biggest first, each only where no other stands; a held site's
 * without the lozenge, its mark being in the picture), and nothing when
 * the map isn't answering.
 */
async function picture(data: MapData, frame: Frame, pictures: Pictures, selected: string | number | null = null): Promise<MapPicture> {
  const [x, z] = frame.centre
  let labels: MapPicture['labels'] = []
  let src: string | null = null
  try {
    const clip = await renderClip({
      x,
      z,
      span: frame.span,
      map: 'flat',
      aspect: 'wide',
      size: MAP_PICTURE,
      outlines: frame.outlines,
      colour: frame.colour,
      areas: frame.areas,
      courses: frame.courses,
      marks: frame.marks,
    })
    if (!clip.complete) pictures.complete = false
    if (!clip.offline) src = `data:image/jpeg;base64,${clip.image.toString('base64')}`
    const project = ([bx, bz]: Point): [number, number] => [
      (bx - clip.origin[0]) * clip.ppb,
      (bz - clip.origin[1]) * clip.ppb,
    ]
    const taken: { x: number; y: number; w: number; h: number }[] = []
    if (frame.clear) {
      const [px, py] = project(frame.clear)
      taken.push({ x: px - 48, y: py - 48, w: 96, h: 96 })
    }
    const inset = 16
    for (const { id, at, text: name, site, nation } of frame.names ?? ownNames(data)) {
      if (!at) continue
      const [px, py] = project(at)
      const text = spoken(name).toUpperCase()
      const w = nation ? text.length * 9.6 + 22 : text.length * 15 * 0.68 + 24
      const h = nation ? 24 : 30
      const box = { x: px - w / 2, y: nation ? py - h / 2 : py - (site ? 20 : 15) - h, w, h }
      if (box.x < inset || box.y < inset || box.x + w > MAP_PICTURE.width - inset) continue
      if (taken.some((o) => box.x < o.x + o.w && box.x + w > o.x && box.y < o.y + o.h && box.y + h > o.y)) continue
      taken.push(box)
      labels.push({ x: px, y: py, text, selected: id === selected, site, nation })
    }
  } catch {
    // The map could not be drawn: the card goes out without it, and briefly.
    pictures.complete = false
    labels = []
  }
  return { src, labels }
}

// ── The cards ───────────────────────────────────────────────────────────────

const survey = ([x, z]: Point, y?: number | null): string =>
  [`X ${Math.round(x)}`, ...(y != null ? [`Y ${Math.round(y)}`] : []), `Z ${Math.round(z)}`].join('  /  ')

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`

/** "Oct 10 2026", as Towny writes it, in the site's own date form; the raw text if it won't parse. */
function foundedOn(raw: string | null): string | null {
  if (!raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : (formatDate(date.toISOString()) ?? raw)
}

const townName = (data: MapData, id: number | null): string | null => {
  const town = data.towns.find((candidate) => candidate.id === id)
  return town ? spoken(town.name) : null
}

const card = (subject: MapSubject, picture: MapPicture, facts: MapFact[], survey: string | null): MapCard => ({
  kind: 'map',
  subject,
  picture,
  facts,
  survey,
})

/** /maps/nation/azania: the heartland of the nation's towns, every claim outlined and named, the held sites marked. */
async function nation(data: MapData, pictures: Pictures): Promise<Loaded> {
  const heart = heartland(data.towns) ?? { minX: 3000, maxX: 5600, minZ: 4400, maxZ: 7200 }
  const centre = centreOf(heart)
  const span = fitSpan(heart, MARGIN.nation, MIN_SPAN.nation)
  const bounds = extent(centre, span)
  // The figures count players' towns alone: a held site's bot isn't a resident.
  const towns = settlements(data.towns)
  const shown = await picture(
    data,
    {
      centre,
      span,
      outlines: towns.flatMap((town) => town.claims),
      colour: GROUND.sea700,
      courses: roadsIn(data, bounds, null).filter((course) => course.blocks >= 5),
      marks: sitesIn(data, bounds, null),
    },
    pictures,
  )
  const residents = towns.reduce((total, town) => total + town.residents, 0)
  const chunks = towns.reduce((total, town) => total + town.chunks, 0)
  const coming = data.events.filter((event) => eventPhase(event) !== 'past').length
  const { sites, total } = holdingsOf(data.towns)
  return {
    card: card(
      { what: 'nation', name: 'Azania', line: 'Its towns, places, roads and events, on the Rulercraft map.' },
      shown,
      [
        { label: 'Towns', value: String(towns.length) },
        { label: 'Residents', value: residents.toLocaleString('en-GB') },
        { label: 'Claimed chunks', value: chunks.toLocaleString('en-GB') },
        { label: 'Events coming', value: String(coming) },
        ...(sites.length
          ? [{ label: count(sites.length, 'site') + ' held', value: incomeWords(total) ?? 'paying nothing' }]
          : []),
      ],
      null,
    ),
    complete: pictures.complete,
  }
}

/** The world as its cards use it, Azania's own towns told apart; null while nobody can say what it holds. */
async function abroadNow(data: MapData) {
  const world = (await worldReading())?.value
  return world ? { abroad: abroadOf(world, data.towns), world, home: homeNationOf(data.towns) } : null
}

/** How much of the world the front's card shows: all of it from pole to pole, and as much of its width as that leaves. */
const WORLD_SPAN = 50_000

/** Every nation's ground in its own colour, as the Rulercraft map has it. */
const groundOf = (towns: { nation: string | null; claims: Outline[]; colour: string | null }[]) => {
  const areas = new Map<string, { outlines: Outline[]; colour: string }>()
  for (const town of towns) {
    if (!town.nation) continue
    const area = areas.get(town.nation) ?? { outlines: [], colour: town.colour ?? GROUND.whitewash }
    area.outlines.push(...town.claims)
    areas.set(town.nation, area)
  }
  return [...areas.values()]
}

/** /maps: the whole world, every nation's ground in its colour and the great ones named. */
async function worldCard(data: MapData, pictures: Pictures): Promise<Loaded> {
  const now = await abroadNow(data)
  if (!now) return { ...(await nation(data, pictures)), complete: false }
  const { abroad, world, home } = now
  const nations = [...world.nations].sort((a, b) => b.chunks - a.chunks)
  const shown = await picture(
    data,
    {
      centre: [3000, 0],
      span: WORLD_SPAN,
      areas: groundOf(world.towns),
      names: nations.slice(0, 16).map((each) => ({
        id: each.name,
        at: abroad.nationByName.get(each.name)?.heart ?? each.capital?.home ?? null,
        text: each.name,
        nation: true,
        site: false,
      })),
    },
    pictures,
    home,
  )
  const towns = world.towns.filter((town) => town.kind === 'town')
  const residents = towns.reduce((total, town) => total + town.residents, 0)
  return {
    card: card(
      { what: 'world' },
      shown,
      [
        { label: 'Nations', value: new Set(towns.map((town) => town.nation?.trim()).filter(Boolean)).size.toLocaleString('en-GB') },
        { label: 'Towns', value: towns.length.toLocaleString('en-GB') },
        { label: 'Residents', value: residents.toLocaleString('en-GB') },
        ...(nations[0] ? [{ label: 'Most ground', value: spoken(nations[0].name) }] : []),
      ],
      null,
    ),
    complete: pictures.complete,
    unversioned: true,
  }
}

const nameOf = (town: AbroadTown): Name => ({ id: town.slug, at: town.home, text: town.name, site: town.kind !== 'town' })

/** Another nation: its heartland in its own colour, its towns named, and its figures. */
async function nationAbroadCard(data: MapData, slug: string, pictures: Pictures): Promise<Loaded | null> {
  const now = await abroadNow(data)
  const page = now && abroadNationPage(now.abroad, slug, now.home)
  const found: AbroadNation | undefined = now?.abroad.nationBySlug.get(slug)
  if (!now || !page || !found) return null
  const { nation: facts, fit } = page
  const bounds = fit ?? extent(found.heart ?? [0, 0], MIN_SPAN.nation)
  const shown = await picture(
    data,
    {
      centre: centreOf(bounds),
      span: fitSpan(bounds, MARGIN.nation, MIN_SPAN.town),
      outlines: found.members.flatMap((town) => town.claims),
      colour: found.colour ?? GROUND.sea700,
      areas: groundOf(now.world.towns.filter((town) => !sameNation(town.nation, found.name))),
      names: found.members.map(nameOf),
    },
    pictures,
    facts.capital?.slug ?? null,
  )
  return {
    card: card(
      { what: 'nation', name: spoken(facts.name), line: `${count(facts.towns, 'town')} on the Rulercraft map.` },
      shown,
      [
        ...(facts.capital ? [{ label: 'Capital', value: spoken(facts.capital.name) }] : []),
        { label: 'Towns', value: facts.towns.toLocaleString('en-GB') },
        { label: 'Residents', value: facts.residents.toLocaleString('en-GB') },
        { label: 'Claimed chunks', value: facts.chunks.toLocaleString('en-GB') },
      ],
      facts.capital ? survey(facts.capital.home) : null,
    ),
    complete: pictures.complete,
    unversioned: true,
  }
}

/** Anywhere abroad: a players' town, a site another nation holds, or one of the server's own places. */
async function townAbroadCard(data: MapData, slug: string, pictures: Pictures): Promise<Loaded | null> {
  const now = await abroadNow(data)
  const page = now && abroadTownPage(now.abroad, slug, now.home)
  const found = now?.abroad.townBySlug.get(slug)
  if (!now || page?.kind !== 'town' || !found) return null
  const { town, nation: of, route } = page
  const centre = town.home ?? (town.fit ? centreOf(town.fit) : ([0, 0] as Point))
  const around = town.fit ?? extent(centre, MIN_SPAN.town)
  const server = isServerKind(town.kind) ? town.kind : null
  const site = isSiteKind(town.kind) ? town.kind : null
  const glyph = server ? SERVER_GLYPHS[server] : site ? SITE_GLYPHS[site] : null
  const facts: SiteFacts | null = site ? { kind: site, income: town.income, resource: town.resource, note: null } : null
  const [shown, ruler] = await Promise.all([
    picture(
      data,
      {
        centre: centreOf(around),
        span: fitSpan(around, MARGIN.town, MIN_SPAN.town),
        outlines: found.claims,
        colour: server ? SERVER_INKS[server].edge : site ? GROUND.saffronDeep : (found.colour ?? GROUND.sea700),
        areas: groundOf(now.world.towns.filter((other) => other.name !== found.name)),
        names: [found, ...now.abroad.towns.filter((other) => other.slug !== slug)].map(nameOf),
        marks:
          glyph && town.home
            ? [
                {
                  x: town.home[0],
                  z: town.home[1],
                  colour: server ? SERVER_INKS[server].mark : GROUND.whitewash,
                  ring: server ? SERVER_INKS[server].rim : GROUND.saffronDeep,
                  ink: server ? SERVER_INKS[server].glyph : siteInk(facts!),
                  radius: 16,
                  glyph,
                },
              ]
            : [],
      },
      pictures,
      slug,
    ),
    town.ruler && !glyph
      ? pictures.byline({ name: town.ruler, title: 'Ruler', avatar: playerAvatar(town.ruler) })
      : Promise.resolve(null),
  ])
  const name = spoken(town.name)
  const way = route ? { command: route.command, then: route.then } : null
  const subject: MapSubject = server
    ? {
        what: 'server',
        name,
        kind: SERVER_WORDS[server].label,
        about: serverAbout(server).join(' '),
        spawn: way,
        mark: { ...SERVER_GLYPHS[server], colour: SERVER_INKS[server].mark, ink: SERVER_INKS[server].glyph },
      }
    : facts
      ? {
          what: 'site',
          name,
          kind: siteTitle(facts),
          holder: of ? spoken(of.name) : 'nobody',
          pays: incomeWords(facts.income),
          terms: siteTerms(facts).join(' '),
          spawn: way,
          mark: { ...SITE_GLYPHS[site!], ink: siteInk(facts) },
        }
      : {
          what: 'town',
          name,
          nation: of ? spoken(of.name) : null,
          ruler,
          spawn: town.home ? { command: spawnCommand(town), open: town.publicSpawn } : null,
        }
  const chunks: MapFact = { label: 'Claimed chunks', value: town.chunks.toLocaleString('en-GB') }
  const particulars: MapFact[] = server
    ? []
    : facts
      ? [{ label: 'Held by', value: of ? spoken(of.name) : 'Nobody' }, chunks]
      : [
          { label: town.residents === 1 ? 'Resident' : 'Residents', value: town.residents.toLocaleString('en-GB') },
          chunks,
          { label: 'Founded', value: foundedOn(town.founded) ?? 'Not recorded' },
          ...(town.capital && of ? [{ label: 'Capital of', value: spoken(of.name) }] : []),
        ]
  return {
    card: card(subject, shown, particulars, town.home ? survey(town.home) : null),
    complete: pictures.complete,
    unversioned: true,
  }
}

/**
 * A held site: its claims in the treasury's gold around its mark, what it
 * is and pays, its terms, and the nearest town's spawn with the walk, since
 * a site is nobody's `/t spawn`.
 */
async function siteCard(data: MapData, town: MapTown, facts: SiteFacts, pictures: Pictures): Promise<Loaded> {
  const centre = townCentre(town) ?? ([0, 0] as Point)
  const around = townFit(town) ?? extent(centre, MIN_SPAN.town)
  const span = fitSpan(around, MARGIN.town, MIN_SPAN.town)
  const bounds = extent(centre, span)
  const shown = await picture(
    data,
    {
      centre,
      span,
      outlines: town.claims,
      colour: GROUND.saffronDeep,
      courses: roadsIn(data, bounds, null),
      marks: [...placesIn(data, bounds, null), ...sitesIn(data, bounds, town)],
    },
    pictures,
    town.id,
  )
  const route = town.home ? spawnRoute(town.home, data.towns) : null
  const places = data.places.filter((place) => place.town === town.id).length
  const produces = facts.kind === 'quarry' ? resourceWords(facts.resource) : null
  return {
    card: card(
      {
        what: 'site',
        name: spoken(town.name),
        kind: siteTitle(facts),
        holder: 'Azania',
        pays: incomeWords(facts.income),
        terms: siteTerms(facts).join(' '),
        spawn: route ? { command: route.command, then: route.then } : null,
        mark: {
          ...(SITE_GLYPHS[facts.kind as keyof typeof SITE_GLYPHS] ?? SITE_GLYPHS.site),
          ink: siteInk(facts),
        },
      },
      shown,
      [
        {
          label: 'Held by',
          value: town.nation && town.nation.toLowerCase() !== 'azania' ? `Azania (${spoken(town.nation)})` : 'Azania',
        },
        ...(produces ? [{ label: 'Produces', value: produces.adjective }] : []),
        { label: 'Claimed chunks', value: town.chunks.toLocaleString('en-GB') },
        { label: 'Places', value: places ? String(places) : 'None yet' },
      ],
      town.home ? survey(town.home, 64) : null,
    ),
    complete: pictures.complete,
  }
}

/** A town: its claims outlined around its home, the ruler's head, and Towny's figures. */
async function townCard(data: MapData, town: MapTown, pictures: Pictures): Promise<Loaded> {
  const centre = townCentre(town) ?? ([0, 0] as Point)
  const around = townFit(town) ?? extent(centre, MIN_SPAN.town)
  const span = fitSpan(around, MARGIN.town, MIN_SPAN.town)
  const bounds = extent(centre, span)
  const [shown, ruler] = await Promise.all([
    picture(
      data,
      {
        centre,
        span,
        outlines: town.claims,
        colour: GROUND.sea700,
        courses: roadsIn(data, bounds, null),
        marks: placesIn(data, bounds, null),
      },
      pictures,
      town.id,
    ),
    rulerOf(town, pictures),
  ])
  const places = data.places.filter((place) => place.town === town.id).length
  return {
    card: card(
      {
        what: 'town',
        name: spoken(town.name),
        nation: town.nation ? spoken(town.nation) : null,
        ruler,
        spawn: town.home ? { command: spawnCommand(town), open: town.publicSpawn } : null,
      },
      shown,
      [
        { label: town.residents === 1 ? 'Resident' : 'Residents', value: town.residents.toLocaleString('en-GB') },
        { label: 'Claimed chunks', value: town.chunks.toLocaleString('en-GB') },
        { label: 'Founded', value: foundedOn(town.founded) ?? 'Not recorded' },
        { label: 'Places', value: places ? String(places) : 'None yet' },
      ],
      town.home ? survey(town.home, 64) : null,
    ),
    complete: pictures.complete,
  }
}

/** The ruler as a byline, with their head from the skin service, or a Bedrock player's initial, which there is nothing to fetch for. */
const rulerOf = (town: MapTown, pictures: Pictures): Promise<CardByline | null> =>
  town.ruler
    ? pictures.byline({ name: town.ruler, title: 'Ruler', avatar: playerAvatar(town.ruler) })
    : Promise.resolve(null)

/** A place: its pin, large, with the building's outline if it has one, and its category and lines. */
async function placeCard(data: MapData, place: MapPlace, pictures: Pictures): Promise<Loaded> {
  const outline = place.outline ? boundsOf(place.outline) : null
  const span = outline ? fitSpan(outline, MARGIN.place, MIN_SPAN.place) : MIN_SPAN.place
  const bounds = extent(place.point, span)
  const colour = placeColour(place)
  const shown = await picture(
    data,
    {
      centre: place.point,
      span,
      outlines: place.outline ? [{ x: place.outline.map(([x]) => x), z: place.outline.map(([, z]) => z) }] : [],
      // The outline in the colour chosen for its area, as the map draws it; the category keeps its own.
      colour: place.areaColour ? AREA_COLOURS[place.areaColour].ink : colour,
      courses: roadsIn(data, bounds, null),
      marks: placesIn(data, bounds, place),
      clear: place.point,
    },
    pictures,
  )
  const category = PLACE_CATEGORIES[place.category]
  const town = townName(data, place.town)
  const coming = data.events.filter((event) => event.place === place.id && eventPhase(event) !== 'past').length
  const facts: MapFact[] = [
    ...(town ? [{ label: 'In', value: town }] : []),
    ...(coming ? [{ label: 'Events coming', value: String(coming) }] : []),
    ...(place.y != null ? [{ label: 'Height', value: `Y ${Math.round(place.y)}` }] : []),
  ]
  return {
    card: card(
      {
        what: 'place',
        name: place.name,
        category: { label: category.label, d: ICONS[place.category].d, fill: Boolean(ICONS[place.category].fill), colour },
        town,
        description: tidy(place.description),
      },
      shown,
      facts,
      survey(place.point, place.y),
    ),
    complete: pictures.complete,
  }
}

/** A road: its whole course, picked out in gold among the roads around it. */
async function roadCard(data: MapData, road: MapRoad, pictures: Pictures): Promise<Loaded> {
  const course = roadCourse(road.line, road.shape, road.corners)
  const along = boundsOf(course) ?? extent(road.line[0], MIN_SPAN.road)
  const centre = centreOf(along)
  const span = fitSpan(along, MARGIN.road, MIN_SPAN.road)
  const bounds = extent(centre, span)
  const shown = await picture(
    data,
    { centre, span, courses: roadsIn(data, bounds, road), marks: placesIn(data, bounds, null) },
    pictures,
  )
  const length = Math.round(pathLength(course))
  const from = road.line[0]
  const to = road.line[road.line.length - 1]
  const kind = ROAD_KINDS[road.kind].label
  const town = townName(data, road.town)
  const heading = compassFrom(from, to)
  const description = `${/^[AEIOU]/i.test(kind) ? 'An' : 'A'} ${kind.toLowerCase()} ${town ? `in ${town}` : 'between towns'}, ${length.toLocaleString('en-GB')} blocks along its ${road.shape === 'curved' ? 'curve' : 'course'}${heading ? `, running ${heading}` : ''}.`
  return {
    card: card(
      { what: 'road', name: road.name ?? 'Unnamed road', kind, town, description },
      shown,
      [
        { label: 'Length', value: `${length.toLocaleString('en-GB')} blocks` },
        { label: 'Course', value: road.shape === 'curved' ? 'Curved' : `${road.line.length} points` },
      ],
      `${survey(from)}   →   ${survey(to)}`,
    ),
    complete: pictures.complete,
  }
}

/** An event: its pennant where it's held, and when, in UTC, since a card can't know the reader's clock. */
async function eventCard(data: MapData, event: MapEvent, pictures: Pictures): Promise<Loaded> {
  const place = event.place != null ? (data.places.find((candidate) => candidate.id === event.place) ?? null) : null
  const span = MIN_SPAN.event
  const bounds = extent(event.point, span)
  // Beside the place's own pin, as the map sets it.
  const ppb = MAP_PICTURE.width / span
  const shown = await picture(
    data,
    {
      centre: event.point,
      span,
      courses: roadsIn(data, bounds, null),
      marks: [
        ...placesIn(data, bounds, null),
        { x: event.point[0] + 18 / ppb, z: event.point[1] - 16 / ppb, colour: GROUND.coral, radius: 14, glyph: PENNANT },
      ],
      clear: event.point,
    },
    pictures,
  )
  const town = townName(data, event.town)
  const where = place ? `${place.name}${town ? `, ${town}` : ''}` : (town ?? `${Math.round(event.point[0])}, ${Math.round(event.point[1])}`)
  const start = new Date(event.startsAt)
  const end = event.endsAt ? new Date(event.endsAt) : null
  const utc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
  const clock = utc({ hour: '2-digit', minute: '2-digit' })
  const sameDay = end ? utc({ dateStyle: 'short' }).format(start) === utc({ dateStyle: 'short' }).format(end) : true
  const time = end
    ? sameDay
      ? `${clock.format(start)}–${clock.format(end)} UTC`
      : `${clock.format(start)} to ${utc({ weekday: 'short', day: 'numeric', month: 'short' }).format(end)}, ${clock.format(end)} UTC`
    : `${clock.format(start)} UTC`
  const hours = end ? (end.getTime() - start.getTime()) / 3600000 : null
  const lasts =
    hours == null || hours <= 0
      ? null
      : hours < 1
        ? `${Math.round(hours * 60)} minutes`
        : `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hour${hours === 1 ? '' : 's'}`
  return {
    card: card(
      {
        what: 'event',
        title: event.title,
        leaf: {
          day: utc({ day: 'numeric' }).format(start),
          month: utc({ month: 'short' }).format(start),
          weekday: utc({ weekday: 'short' }).format(start),
        },
        time,
        where,
        town,
        description: tidy(event.description),
      },
      shown,
      [
        ...(event.host ? [{ label: 'Hosted by', value: event.host }] : []),
        ...(lasts ? [{ label: 'Lasts', value: lasts }] : []),
        { label: 'Date', value: utc({ day: 'numeric', month: 'short', year: 'numeric' }).format(start) },
      ],
      survey(event.point),
    ),
    complete: pictures.complete,
  }
}

/** A description as one run of text, for a line clamp. */
const tidy = (text: string | null): string | null => text?.replace(/\s+/g, ' ').trim() || null
