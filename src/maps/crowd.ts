import type { MapPlace } from './data'
import { inRing, type Point } from './geo'
import { pixelsPerBlock } from './palette'
import type { Drawing, PlaceCategory } from './registry'

/*
 * Which places show at a zoom. No pin ever lies on another: where two
 * would, the one that ranks lower waits until there's room. What decides
 * is the zoom alone, never where the page's edges are, so panning swaps
 * nothing; and each place has one zoom from which it shows, so zooming in
 * only ever adds pins. Those zooms are worked out once per list of places
 * (`standings`); what's picked, and the events, are reckoned with per
 * drawing, a few against the places near them.
 *
 * Pure arithmetic, in Node for the tests (scripts/test-crowd.ts), on the
 * live map and in the stills alike.
 */

/** Places show from this zoom: further out a town is a hundred pixels across, and its places would only be speckles on it. */
export const PLACES_FROM = -2.5
/** From here in every place shows, those too near each other ever to part set about their spot. */
export const ALL_FROM = 2

/** A pin's size by zoom, nearest zoom first: from each zoom in, times its full size. */
const SIZES = [
  { from: -0.5, pin: 1, event: 1 },
  { from: -1.5, pin: 0.8, event: 0.85 },
  { from: -Infinity, pin: 0.6, event: 0.7 },
] as const
const sizeAt = (zoom: number) => SIZES.find(({ from }) => zoom >= from)!
export const pinScale = (zoom: number): number => sizeAt(zoom).pin
export const eventScale = (zoom: number): number => sizeAt(zoom).event

/** The pin's disc, and an event's, at full size; each has half its rim outside. */
export const PIN = 12
export const EVENT = 9
const RIM = 0.75
/** Where an event's mark stands from the event's own point, at full size. */
export const EVENT_OFF: Point = [16, -14]
/** The room kept between two pins, in px. */
const GAP = 3
/** How far across a picked pin's ring and all is from its middle: a fifth larger, and ringed. */
const PICKED = 20
/** Nearer than this, in blocks, an event is at the place, and its mark sits on the pin's shoulder. */
const AT = 3

/** How far apart the middles must be, by size. */
const PINS = SIZES.map(({ pin }) => 2 * (PIN + RIM) * pin + GAP)
const PICKS = SIZES.map(({ pin }) => (PIN + RIM + PICKED) * pin + 1)
const EVENTS = SIZES.map(({ pin, event }) => (PIN + RIM) * pin + (EVENT + RIM) * event + 1)
const STILL = SIZES.map(() => [0, 0] as Point)
const EVENT_OFFS = SIZES.map(({ event }) => [EVENT_OFF[0] * event, EVENT_OFF[1] * event] as Point)

/**
 * The zoom from which two marks lie clear of each other for good: the
 * second (dx, dz) blocks from the first, set `offs` px from its point, and
 * the two needing `needs` px between them, by size. Between them on the
 * page lie |d·p + o| px at p px a block, so they overlap between the roots
 * of a quadratic; the last such stretch, going in, is the one that counts.
 * Infinity when they never part, −Infinity when they never meet.
 */
export function partFrom(dx: number, dz: number, needs: readonly number[] = PINS, offs: readonly Point[] = STILL): number {
  const a = dx * dx + dz * dz
  let until = Infinity
  for (let i = 0; i < SIZES.length; i++) {
    const { from } = SIZES[i]
    const [ox, oy] = offs[i]
    const c = ox * ox + oy * oy - needs[i] * needs[i]
    if (a === 0) {
      if (c < 0) return until
    } else {
      const b = dx * ox + dz * oy
      const root = b * b - a * c
      if (root > 0) {
        const last = (-b + Math.sqrt(root)) / a
        const first = (-b - Math.sqrt(root)) / a
        const zoom = last > 0 ? Math.log2(last / 2) : -Infinity
        if (zoom > from && (first <= 0 || Math.log2(first / 2) < until)) return Math.min(zoom, until)
      }
    }
    until = from
  }
  return -Infinity
}

/** What people find their way by, and what warns them, before what they look for once there; homes and sheds last. */
const FIRST = new Set<PlaceCategory>(['townhall', 'government', 'embassy', 'museum', 'worship', 'monument', 'castle', 'station', 'port', 'airfield', 'portal', 'stargate', 'landmark', 'danger'])
const LAST = new Set<PlaceCategory>(['farm', 'mine', 'workshop', 'smithy', 'warehouse', 'forestry', 'residence', 'other'])

/** How much a place counts for: what it is, then how much is told of it (photos, a description, its building drawn). */
export const weight = (place: Pick<MapPlace, 'category' | 'photos' | 'description' | 'outline'>): number =>
  (FIRST.has(place.category) ? 4 : LAST.has(place.category) ? 0 : 2) +
  (place.photos.length ? 2 : 0) +
  (place.description ? 1 : 0) +
  (place.outline ? 1 : 0)

/** From which zoom a place shows, and how far from its spot its pin stands once every place does (none for most), in px. */
export type Standing = { from: number; off: Point }

/** The places in their order, and each one's standing. */
export type Standings = { ordered: MapPlace[]; of: Map<number, Standing> }

const NOWHERE: Point = [0, 0]

/** The spots about a point a crowded pin may take, nearest first: rings of six, twelve, eighteen, a pin and its gap apart. */
const SPOTS: Point[] = [1, 2, 3, 4].flatMap((ring) =>
  Array.from({ length: ring * 6 }, (_, i): Point => {
    const turn = (i / (ring * 6)) * 2 * Math.PI
    return [Math.cos(turn) * ring * (PINS[0] + 0.5), Math.sin(turn) * ring * (PINS[0] + 0.5)]
  }),
)
/** The zooms a crowded pin's spot is tried at, up to the map's closest. */
const TRIED = [2, 2.25, 2.5, 2.75, 3].map(pixelsPerBlock)

/** Past this distance, in blocks, two pins lie clear wherever places show; the grid's cell. */
const REACH = Math.ceil(Math.max(...PINS) / pixelsPerBlock(PLACES_FROM)) + 1

const cache = new WeakMap<MapPlace[], Standings>()

/**
 * Every place's standing, worked out once per list. In their order, each
 * waits for the last of those before it that it would lie on: one that
 * itself comes only once the two are clear is never in its way.
 */
export function standings(places: MapPlace[]): Standings {
  const known = cache.get(places)
  if (known) return known
  const ordered = places
    .map((place) => ({ place, weight: weight(place) }))
    .sort((a, b) => b.weight - a.weight || a.place.id - b.place.id)
    .map(({ place }) => place)
  const count = ordered.length
  const of = new Map<number, Standing>()
  const from = new Float64Array(count)
  const offs: Point[] = new Array(count).fill(NOWHERE)

  const cells = new Map<string, number[]>()
  const cellOf = (v: number) => Math.floor(v / REACH)
  /** Goes through those near a point put in so far, until told to stop. */
  const near = ([x, z]: Point, visit: (index: number) => boolean) => {
    for (let cx = cellOf(x) - 1; cx <= cellOf(x) + 1; cx++)
      for (let cz = cellOf(z) - 1; cz <= cellOf(z) + 1; cz++) {
        const cell = cells.get(`${cx}:${cz}`)
        if (cell) for (const index of cell) if (visit(index)) return
      }
  }
  const put = (index: number) => {
    const [x, z] = ordered[index].point
    const key = `${cellOf(x)}:${cellOf(z)}`
    const cell = cells.get(key)
    if (cell) cell.push(index)
    else cells.set(key, [index])
  }

  const crowded: number[] = []
  for (let i = 0; i < count; i++) {
    const [x, z] = ordered[i].point
    let zoom = PLACES_FROM
    // The nearest one in its way so far: only a nearer one can hold it longer.
    let nearest = Infinity
    near(ordered[i].point, (j) => {
      const dx = ordered[j].point[0] - x
      const dz = ordered[j].point[1] - z
      const apart = dx * dx + dz * dz
      if (apart >= nearest) return false
      const clear = partFrom(dx, dz)
      if (from[j] >= clear) return false
      nearest = apart
      zoom = Math.max(zoom, clear)
      return zoom === Infinity
    })
    if (zoom > ALL_FROM) crowded.push(i)
    from[i] = Math.min(zoom, ALL_FROM)
    put(i)
  }

  // Those that would still lie on another when all are shown stand about their spot instead, clear of everyone at every zoom from there.
  const settled = new Uint8Array(count).fill(1)
  for (const i of crowded) settled[i] = 0
  const need = PINS[0] * PINS[0]
  const reach = (4 * (PINS[0] + 0.5) * 2 + PINS[0]) / TRIED[0]
  let full: Point | null = null
  for (const i of crowded) {
    const { point } = ordered[i]
    settled[i] = 1
    // Its rings were full for the one before it, on the very same block: so they are for it.
    if (full && full[0] === point[0] && full[1] === point[1]) continue
    const around: number[] = []
    near(point, (j) => {
      if (j !== i && settled[j] && Math.abs(ordered[j].point[0] - point[0]) < reach && Math.abs(ordered[j].point[1] - point[1]) < reach) around.push(j)
      return false
    })
    const spot = SPOTS.find(([sx, sy]) =>
      around.every((j) => {
        const dx = ordered[j].point[0] - point[0]
        const dz = ordered[j].point[1] - point[1]
        return TRIED.every((ppb) => (dx * ppb + offs[j][0] - sx) ** 2 + (dz * ppb + offs[j][1] - sy) ** 2 >= need)
      }),
    )
    if (spot) offs[i] = spot
    else full = point
  }

  for (let i = 0; i < count; i++) of.set(ordered[i].id, { from: from[i], off: offs[i] })
  const found = { ordered, of }
  cache.set(places, found)
  return found
}

/** What has its room whatever the places' order: the picked pins, and the events' marks. */
export type Before = {
  /** Always shown, by id: the place open, the ones a writer's highlights point at. */
  picked?: ReadonlySet<number>
  /** Pins drawn by someone else (the editor's own). */
  pins?: Point[]
  /** The events shown, and the place each is at. */
  events?: { point: Point; place: number | null }[]
}

/** One place as it shows: from which zoom, and how far from its spot. */
export type Shown = { place: MapPlace; from: number; off: Point }

/**
 * From which zoom each of `places` shows, in their order, with what comes
 * before them given its room; `all` is the whole list they're of, whose
 * standings hold whichever of them are on the page.
 */
export function showing(places: MapPlace[], all: MapPlace[], { picked, pins = [], events = [] }: Before = {}): Shown[] {
  const { of, ordered } = standings(all)
  const wanted = places === all ? null : new Set(places)
  const picks = [...pins, ...(picked?.size ? all.filter((place) => picked.has(place.id)).map((place) => place.point) : [])]
  const shown: Shown[] = []
  for (const place of ordered) {
    if (wanted && !wanted.has(place)) continue
    const { from, off } = of.get(place.id)!
    if (picked?.has(place.id)) {
      shown.push({ place, from: -Infinity, off })
      continue
    }
    const [x, z] = place.point
    let zoom = from
    const wait = (clear: number) => {
      if (clear > zoom) zoom = Math.min(clear, ALL_FROM)
    }
    for (const [px, pz] of picks) if (Math.abs(px - x) < 2 * REACH && Math.abs(pz - z) < 2 * REACH) wait(partFrom(px - x, pz - z, PICKS))
    for (const event of events) {
      const dx = event.point[0] - x
      const dz = event.point[1] - z
      if (event.place === place.id || Math.abs(dx) > 2 * REACH || Math.abs(dz) > 2 * REACH || Math.hypot(dx, dz) < AT) continue
      wait(partFrom(dx, dz, EVENTS, EVENT_OFFS))
    }
    shown.push({ place, from: zoom, off })
  }
  return shown
}

/** Within this many blocks, a writer's pin or words are about a place. */
const ABOUT = 8

/**
 * The places a view's highlights are about, which mustn't vanish from its
 * picture: the nearest to a pin, to words or to an arrow's head, and the
 * foremost inside an area.
 */
export function pointedAt(places: MapPlace[], drawings: Drawing[]): Set<number> {
  const found = new Set<number>()
  if (!drawings.length) return found
  const { ordered } = standings(places)
  for (const drawing of drawings) {
    if (drawing.kind === 'area') {
      const inside = ordered.find((place) => inRing(place.point, drawing.points))
      if (inside) found.add(inside.id)
      continue
    }
    const at = drawing.kind === 'line' ? (drawing.arrow ? drawing.points[drawing.points.length - 1] : null) : drawing.at
    if (!at) continue
    let best: MapPlace | null = null
    let least = ABOUT
    for (const place of ordered) {
      const apart = Math.hypot(place.point[0] - at[0], place.point[1] - at[1])
      if (apart <= least && (apart < least || !best)) {
        best = place
        least = apart
      }
    }
    if (best) found.add(best.id)
  }
  return found
}
