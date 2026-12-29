import { roadPoints, type MapRoad } from '@/maps/data'
import { boundsOf, pathLength, type Point } from '@/maps/geo'
import { overpassesOf } from '@/maps/junctions'
import {
  beyondEdge,
  carriagewayReach,
  distanceAlong,
  laneAreas,
  laneEndsOf,
  laneMouth,
  lanesAt,
  lanesWidth,
  marksAlong,
  reachOf,
  teeSide,
  teesOf,
  type LaneEnd,
  type LaneMark,
  type LanePart,
  type RoadAreas,
  type RoadLanes,
  type Tee,
} from '@/maps/lanes'
import { GROUND, LANE_PAINT, ROAD_ORDER, ROAD_STYLES, type RoadStyle } from '@/maps/palette'
import { confluences, type Joined } from '@/maps/confluence'
import { waterAreas, type Water } from '@/maps/waters'
import { courseWorks, openStretches, type Stretch } from '@/maps/works'

import {
  boundsTouch,
  halo,
  inBounds,
  LabelPlacer,
  named,
  pathOf,
  steadyType,
  steadyWidth,
  textWidth,
  type Projection,
} from './projection'

/*
 * With lanes (src/maps/lanes.ts), a road close in is drawn as built: once
 * its carriageway is wider on the page than its class would draw it (and
 * never further out than a block a pixel), every part of its cross-section
 * is an area along its course, lanes in the class's fill, grass and paving
 * and pavements in their own (src/maps/palette.ts → LANE_PAINT), with the
 * lines between the lanes, a kerb where the road meets a verge or a
 * pavement, its two edges as its casing, and chevrons along each lane the
 * way its traffic runs, once a lane is wide enough to carry them. All of
 * it solid inside the same wash, so the build shows through and the drawn
 * lanes lie on the real ones. A divided road a little further out is two
 * carriageways about a strip of green: the twin lines of a dual
 * carriageway. Further out still, the road is drawn by its class as any other.
 *
 * A road under construction (src/maps/works.ts) is drawn along the whole
 * course that's planned: the stretches that are done as the road itself,
 * those still open as its own line in short dashes, as a map draws a road
 * to come or a river that runs dry. At true width the open stretches are
 * the road's outline alone, dashed, with nothing laid in it yet.
 *
 * A river or a canal with widths (src/maps/waters.ts) is drawn as wide as
 * it is, once that's wider on the page than its class's line: the water
 * between its two banks, opening out and drawing in as they do; what's
 * still to be dug as a dry bed, pale, its banks marked in dashes. Where
 * how far it goes isn't decided (openEnded), the open stretch at an end of
 * the line fades out towards it, line or bed: it goes on, nobody knows
 * how far. Where such rivers meet they're one surface
 * (src/maps/confluence.ts): no bank inside another river, the corners of a
 * mouth rounded, water stopping at a clear edge against a bed still dry.
 *
 * Where the lanes change along the road (lanes.ts → changes), the parts
 * taper as the areas give them, and the lines and chevrons run only where
 * their part is there. Where a road at true width ends on another in a T
 * (teesOf), its drawing is clipped at the other road's near edge, along
 * that road's curve, so its lanes stop at the kerb instead of reaching
 * across and beyond with a square-cut end. Where a road ends on another's
 * lane (laneEndsOf: a slip road off the outer lane, a turn into the far
 * one), the two are cut to meet edge to edge (laneMouth): the stem's lanes
 * run to the edge of the lane it leaves, and the road it leaves opens
 * where the stem passes, its pavement, kerb and edge, and any lane or
 * median crossed on the way to an inner lane.
 */

type Props = {
  projection: Projection
  roads: MapRoad[]
  /** Where the plan put each road's name (./labels.ts); none without it. */
  labels?: Map<number, RoadName>
  selected?: number | null
  onSelect?: (road: MapRoad) => void
  /**
   * The roads, their names, or both (the default). The live map draws the
   * roads with the ground and the names over it, where they keep their size
   * mid-zoom (leaflet/canvas.tsx → OnTop).
   */
  part?: 'roads' | 'names'
  /**
   * Waterways drawn elsewhere that those here may meet: the one being
   * edited for the map's own layer, the map's for the editor's preview.
   * Not drawn, only joined to (src/maps/confluence.ts).
   */
  beside?: MapRoad[]
}

/** A road's name, placed: how far along the course it sits, as a fraction. */
export type RoadName = { offset: number }

/** The point a fraction of the way along a line, by length. */
function pointAlong(line: Point[], fraction: number): Point {
  const target = pathLength(line) * fraction
  let walked = 0
  for (let i = 1; i < line.length; i++) {
    const step = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
    if (walked + step >= target) {
      const t = step === 0 ? 0 : (target - walked) / step
      return [
        line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t,
        line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t,
      ]
    }
    walked += step
  }
  return line[line.length - 1]
}

/** Where two roads' courses cross without a node they share: one passes over the other (src/maps/junctions.ts). */
type Overpass = ReturnType<typeof overpassesOf>[number]

/**
 * Something worked out once for a set of roads and kept by it (the bridges
 * among them, the Ts): the layer is drawn again at every settle of the
 * map, and the roads change only when one is saved. A fresh array of the
 * same roads (the scene's, filtered) is told by their ids and stamps.
 */
function amongRoads<T>(compute: (roads: MapRoad[]) => T) {
  const byRoads = new WeakMap<MapRoad[], T>()
  let last: { signature: string; value: T } | null = null
  return (roads: MapRoad[]): T => {
    const kept = byRoads.get(roads)
    if (kept) return kept
    const signature = roads.map((road) => `${road.id}:${road.updatedAt ?? ''}:${road.line.length}`).join('|')
    const value = last?.signature === signature ? last.value : compute(roads)
    last = { signature, value }
    byRoads.set(roads, value)
    return value
  }
}

const overpassesAmong = amongRoads<Overpass[]>((roads) => (roads.length > 1 ? overpassesOf(roads) : []))
const teesAmong = amongRoads<Tee<number>[]>((roads) => (roads.length > 1 ? teesOf(roads) : []))
const laneEndsAmong = amongRoads<LaneEnd<number>[]>((roads) => (roads.length > 1 ? laneEndsOf(roads) : []))

/** How much wider than its road a bridge's deck is drawn, in px: its edges, across the road below, are what say "bridge". */
const DECK = 7
/** The deck's edges are shaded a shade darker than the road's casing, so they tell against the road below through the wash. */
const DECK_SHADE = 0.55

/** The piece of a course within `reach` blocks either way of `at`, along it: the deck of a bridge there. */
function pieceAround(course: Point[], at: Point, reach: number): Point[] {
  let best = { segment: 0, point: course[0], distance: Infinity }
  for (let i = 0; i < course.length - 1; i++) {
    const [ax, az] = course[i]
    const [bx, bz] = course[i + 1]
    const dx = bx - ax
    const dz = bz - az
    const length2 = dx * dx + dz * dz
    const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((at[0] - ax) * dx + (at[1] - az) * dz) / length2))
    const point: Point = [ax + dx * t, az + dz * t]
    const d = Math.hypot(point[0] - at[0], point[1] - at[1])
    if (d < best.distance) best = { segment: i, point, distance: d }
  }
  // Out from the spot as far as `reach` runs, each way, through the course's own points on the way.
  const walk = (indices: number[]): Point[] => {
    const out: Point[] = []
    let left = reach
    let here = best.point
    for (const i of indices) {
      const point = course[i]
      const step = Math.hypot(point[0] - here[0], point[1] - here[1])
      if (step >= left) {
        const t = step === 0 ? 0 : left / step
        out.push([here[0] + (point[0] - here[0]) * t, here[1] + (point[1] - here[1]) * t])
        return out
      }
      out.push(point)
      left -= step
      here = point
    }
    return out
  }
  const back = Array.from({ length: best.segment + 1 }, (_, k) => best.segment - k)
  const forward = Array.from({ length: course.length - best.segment - 1 }, (_, k) => best.segment + 1 + k)
  return [...walk(back).reverse(), best.point, ...walk(forward)]
}

const roadWidth = (road: MapRoad, ppb: number) => {
  const style = ROAD_STYLES[road.kind]
  return Math.min(style.maxPx, Math.max(style.minPx, style.blocks * ppb))
}

/*
 * A road with lanes (src/maps/lanes.ts), drawn at its true width once
 * close enough: its parts laid along its course as areas, worked out once
 * per road in blocks and kept, since the layer is drawn again at every
 * settle and the geometry never changes with the view; only the
 * projection does, per render.
 */

/** A road's lanes laid along its course, with the marks along each run of a lane (one per lane on a road the same all along). */
type Laid = RoadAreas & { marks: { index: number; width: number; marks: LaneMark[] }[] }

/** Marks this far apart along a lane, in blocks; every n-th is drawn, as the zoom allows (MARK_GAP). */
const MARK_EVERY = 6
/** Marks never closer than this on the page, in px. */
const MARK_GAP = 48
/** A lane narrower than this on the page carries no marks, in px. */
const MARKED_FROM = 10
/** The zoom in from which a road with lanes shows at its true width (a block a pixel), once that beats its class. */
const TRUE_FROM_PPB = 1

const laidByRoad = new WeakMap<MapRoad, Laid>()
const laidById = new Map<number, { key: string; laid: Laid }>()

/** The road's lanes laid along its course, kept by the road object, and by its id and shape for a fresh copy of the same road. */
function laidOf(road: MapRoad, course: Point[]): Laid | null {
  const { lanes } = road
  if (!lanes) return null
  const kept = laidByRoad.get(road)
  if (kept) return kept
  const key = `${road.shape}|${road.corners.join(',')}|${JSON.stringify(road.line)}|${JSON.stringify(lanes)}`
  const byId = laidById.get(road.id)
  const laid = byId?.key === key ? byId.laid : lay(course, lanes)
  laidByRoad.set(road, laid)
  laidById.set(road.id, { key, laid })
  return laid
}

function lay(course: Point[], lanes: RoadLanes, start = 0): Laid {
  const areas = laneAreas(course, lanes, start)
  return {
    ...areas,
    // Along each run of a lane the way its traffic runs there: a lane turned about by a change carries each way's marks.
    marks: areas.parts.flatMap((p) =>
      p.runs.flatMap((run) =>
        run.part.kind === 'lane' && run.part.dir !== 'both'
          ? [{ index: p.index, width: run.part.width, marks: marksAlong(run.middle, MARK_EVERY, run.part.dir === 'against') }]
          : [],
      ),
    ),
  }
}

/*
 * A road under construction: its course cut into what's done and what's
 * still open, and, with lanes, each done piece laid on its own as it
 * stands that far along, each open one as the outline it will fill. Kept
 * by the road, as its lanes are.
 */
type Works = { done: Point[][]; open: Point[][]; laid: Laid[] | null; outlines: Point[][] }

const worksByRoad = new WeakMap<MapRoad, Works>()

function worksOf(road: MapRoad, course: Point[]): Works | null {
  if (!road.built) return null
  const kept = worksByRoad.get(road)
  if (kept) return kept
  const { done, open } = courseWorks(course, road.built)
  const { lanes } = road
  const whole = lanes && { ...lanes, changes: undefined }
  const works: Works = {
    done,
    open,
    laid: lanes ? done.map((piece) => lay(piece, lanes, distanceAlong(course, piece[0]))) : null,
    // The outline of what's to come, as wide as the road starts out: its changes along the way aren't built yet either.
    outlines: whole ? open.map((piece) => laneAreas(piece, whole).outline) : [],
  }
  worksByRoad.set(road, works)
  return works
}

/*
 * A waterway with widths, in the pieces that have water and those still to
 * be dug, and the whole of it as one ring, which takes the press and the
 * ring about the one chosen. Kept by the road.
 */
type Waters = { done: Water[]; open: Water[]; whole: Point[]; widest: number; ends: [Point, Point] }

const watersByRoad = new WeakMap<MapRoad, Waters | null>()

function watersOf(road: MapRoad, course: Point[]): Waters | null {
  if (road.kind !== 'canal' || !road.widths?.length || course.length < 2) return null
  const kept = watersByRoad.get(road)
  if (kept !== undefined) return kept
  const { done, open, whole: all } = waterAreas(course, road.widths, road.built)
  const whole = all?.ring ?? []
  const ends: [Point, Point] = [course[0], course[course.length - 1]]
  const waters = whole.length ? { done, open, whole, ends, widest: Math.max(...road.widths.map(([, blocks]) => blocks)) } : null
  watersByRoad.set(road, waters)
  return waters
}

/*
 * The wide waterways as one surface, where they meet: worked out once for
 * the rivers drawn wide together and kept while they're the same ones, a
 * few sets back, since the far zooms draw fewer of them wide.
 */
const joins: { roads: MapRoad[]; joined: Map<number, Joined> }[] = []

function joinedOf(roads: MapRoad[], waters: Waters[]): Map<number, Joined> {
  const kept = joins.find((entry) => entry.roads.length === roads.length && entry.roads.every((road, i) => road === roads[i]))
  if (kept) return kept.joined
  const joined = new Map(confluences(waters).map((join, i) => [roads[i].id, join]))
  joins.unshift({ roads, joined })
  joins.length = Math.min(joins.length, 12)
  return joined
}

/** A corner's fill run a hair over its edges, into the rivers it lies between: no seam of ground shows where they touch. */
const seamless = (colour: string) => ({ stroke: colour, strokeLinejoin: 'round' as const, strokeWidth: 1 })

/** The open stretches that fade out, and towards which end of the course: those at an end of a road whose length isn't decided. */
function fadingOf(road: MapRoad, length: number): { stretch: Stretch; towards: 'start' | 'end' }[] {
  if (!road.openEnded || !road.built) return []
  return openStretches(road.built, length).flatMap((stretch): { stretch: Stretch; towards: 'start' | 'end' }[] =>
    length - stretch[1] < 1 ? [{ stretch, towards: 'end' }] : stretch[0] < 1 ? [{ stretch, towards: 'start' }] : [],
  )
}

/**
 * An open stretch's dashes, in widths of the road: drawn, then left out, shorter than any class's own, so a path still
 * to come isn't a path; and never under so many px, so far out, where a river is a hairline, its gaps still show.
 */
const openDash = (width: number) => [Math.max(1.1, 4 / width), Math.max(1.5, 6 / width)]

/** Whether a road with lanes is drawn at its true width here: close enough, and its carriageway wider on the page than its class. */
const atTrueWidth = (road: MapRoad, laid: Laid | null, ppb: number): laid is Laid =>
  laid != null && ppb >= TRUE_FROM_PPB && laid.carriageway * ppb >= roadWidth(road, ppb)

/**
 * A road's width on the page at a spot along it, by its class or, drawn at
 * true width, kerb to kerb and beyond as it stands there (a road whose
 * lanes change is as wide as it is at the spot, not at its widest).
 */
const drawnWidthAt = (road: MapRoad, laid: Laid | null, course: Point[], ppb: number, at: Point) => {
  if (!atTrueWidth(road, laid, ppb)) return roadWidth(road, ppb)
  return (road.lanes?.changes ? lanesWidth(lanesAt(road.lanes, distanceAlong(course, at))) : laid.width) * ppb
}

/** A line's points on the page, each as "x y", so a boundary shared by two parts is projected once. */
const onPaper = (projection: Projection, line: Point[]): string[] =>
  line.map((point) => {
    const [x, y] = projection.project(point)
    return `${x.toFixed(1)} ${y.toFixed(1)}`
  })
const open = (points: string[]) => (points.length ? `M${points.join('L')}` : '')
/** The ring between two boundaries: the one forward, the other back. */
const ring = (a: string[], b: string[]) => `M${a.join('L')}L${b.slice().reverse().join('L')}Z`

/** Chevrons along a lane, every n-th mark as the zoom allows, as one path. */
function chevrons(projection: Projection, marks: LaneMark[], nth: number, size: number): string {
  const spread = 0.62
  let d = ''
  for (let i = 0; i < marks.length; i += nth) {
    const { at, heading } = marks[i]
    const [x, y] = projection.project(at)
    const ax = x - size * Math.cos(heading - spread)
    const ay = y - size * Math.sin(heading - spread)
    const bx = x - size * Math.cos(heading + spread)
    const by = y - size * Math.sin(heading + spread)
    d += `M${ax.toFixed(1)} ${ay.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`
  }
  return d
}

/*
 * The clip paths a road's paths are cut by, by what each path draws: a
 * T's stem is cut whole (teeClips), but a road leaving another's lane is
 * cut in three depths (laneMouth: its lanes to the lane's edge, its kerbs
 * to the road's kerb, its pavements to the road's outer edge), and the
 * road left is cut part by part where the stem passes. Set on each path:
 * the live map moves the paths one by one mid-zoom, and a clip set on a
 * path moves with it.
 */
type RoadClips = {
  /** Its lanes, lines and medians, and the chevrons along the lanes. */
  carriageway?: string
  /** Its kerbs, and its edges beside a lane. */
  kerbs?: string
  /** Its pavements and verges, and its edges beside them. */
  outside?: string
  /** A part opened where another road leaves one of its lanes, by its track; the rest as above. */
  tracks?: Map<number, string>
  /** A kerb opened likewise, by its boundary. */
  boundaries?: Map<number, string>
  /** An edge opened likewise. */
  edges?: { left?: string; right?: string }
}

const onTheRoad = (kind: LanePart['kind']) => kind === 'lane' || kind === 'line'

/** Does the part at `index` lie between lanes (a median), rather than at the side (a verge)? */
const between = (areas: RoadAreas, index: number) =>
  areas.parts.some((p) => p.index < index && p.part.kind === 'lane') && areas.parts.some((p) => p.index > index && p.part.kind === 'lane')

/** The clip a part is cut by: its own, where a stem opens it, else by its depth across the road. */
function clipOfPart(clips: RoadClips | undefined, areas: RoadAreas, index: number): string | undefined {
  if (!clips) return undefined
  const own = clips.tracks?.get(index)
  if (own) return own
  const { kind } = areas.parts[index].part
  return onTheRoad(kind) || (kind === 'strip' && between(areas, index)) ? clips.carriageway : clips.outside
}

/** The clip an edge is cut by: its own where a stem opens it, else as a kerb beside a lane or as the edge of a pavement or verge. */
function clipOfEdge(clips: RoadClips | undefined, areas: RoadAreas, side: 'left' | 'right'): string | undefined {
  if (!clips) return undefined
  const own = clips.edges?.[side]
  if (own) return own
  const outermost = side === 'left' ? areas.parts[0] : areas.parts[areas.parts.length - 1]
  return outermost && onTheRoad(outermost.part.kind) ? clips.kerbs : clips.outside
}

/**
 * A road's two kerbs, open at the ends: its casing, drawn with every other
 * road's before any fill, so roads meeting merge.
 */
function TrueEdges({ projection, laid, casing, edge, clips }: { projection: Projection; laid: Laid; casing: string; edge: number; clips?: RoadClips }) {
  const stroke = { fill: 'none', stroke: casing, strokeLinecap: 'butt' as const, strokeLinejoin: 'round' as const, strokeWidth: edge }
  return (
    <>
      <path clipPath={clipOfEdge(clips, laid, 'left')} d={open(onPaper(projection, laid.edges.left))} {...stroke} />
      <path clipPath={clipOfEdge(clips, laid, 'right')} d={open(onPaper(projection, laid.edges.right))} {...stroke} />
    </>
  )
}

/** A road's areas and lines for this render, from its lanes laid along a course (the whole road, or a bridge's deck). */
function TrueRoad({
  projection,
  areas,
  style,
  marks,
  clips,
}: {
  projection: Projection
  areas: RoadAreas
  style: RoadStyle
  /** The marks along the lanes; none on a bridge's deck. */
  marks?: Laid['marks']
  /** What cuts each path (RoadClips). */
  clips?: RoadClips
}) {
  const { ppb } = projection
  const casing = style.casing ?? GROUND.inkSoft
  const boundaries = areas.boundaries.map((line) => onPaper(projection, line))
  const lined = ppb >= 1.5
  const kerbed = ppb >= 2
  const nth = Math.max(1, Math.ceil(MARK_GAP / (MARK_EVERY * ppb)))
  return (
    <>
      {areas.parts.map(({ part, index, ring: area, runs }) => {
        const clip = clipOfPart(clips, areas, index)
        if (part.kind === 'line') {
          // Each run of the line as its own part there: dashed or solid, as wide as it is.
          if (!lined) return null
          return runs.map((run, r) => {
            if (run.part.kind !== 'line' || !run.middle.length) return null
            const width = Math.max(1, run.part.width * ppb)
            const dash = run.part.style === 'dashed' ? [3 * ppb, 3 * ppb] : undefined
            return (
              <path
                clipPath={clip}
                d={open(onPaper(projection, run.middle))}
                fill="none"
                key={`${index}-${r}`}
                stroke={casing}
                strokeDasharray={dash?.map((n) => n.toFixed(1)).join(' ')}
                strokeWidth={width}
                {...steadyWidth({ min: 1, base: run.part.width * ppb, max: 1e6 }, dash?.map((n) => n / width))}
              />
            )
          })
        }
        if (!area) return null
        const fill = part.kind === 'lane' ? style.fill : part.kind === 'walk' ? LANE_PAINT.walk : LANE_PAINT[part.surface]
        return <path clipPath={clip} d={ring(boundaries[index], boundaries[index + 1])} fill={fill} key={index} stroke="none" />
      })}
      {/* The kerbs between the road and its verges and pavements, where both are there. */}
      {kerbed
        ? areas.kerbs.map((line, i) => (
            <path
              clipPath={clips?.boundaries?.get(areas.kerbBoundaries[i]) ?? clips?.kerbs}
              d={open(onPaper(projection, line))}
              fill="none"
              key={`kerb-${i}`}
              stroke={casing}
              strokeOpacity={0.5}
              strokeWidth={1}
            />
          ))
        : null}
      {/* Which way each lane runs: chevrons along it, once a lane is wide enough on the page to carry them. */}
      {marks?.map(({ index, width, marks: along }, i) => {
        const lanePx = width * ppb
        if (lanePx < MARKED_FROM) return null
        const size = Math.min(9, Math.max(4, lanePx * 0.38))
        return (
          <path
            clipPath={clipOfPart(clips, areas, index)}
            d={chevrons(projection, along, nth, size)}
            fill="none"
            key={`marks-${index}-${i}`}
            stroke={casing}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.75}
            strokeWidth={Math.min(2, Math.max(1.2, size / 5))}
          />
        )
      })}
    </>
  )
}

/*
 * T-junctions: a road at true width ending on another (lanes.ts → teesOf)
 * is cut at that road's near edge, so its lanes run across the other's
 * pavement to its kerb and stop there, along the kerb's curve, rather than
 * reaching across the carriageway and out the far side with a square end.
 * The cut is a clip path: the page less the ground beyond the edge
 * (beyondEdge), even-odd; a road ending on another at both ends takes one
 * clip path cut by the other. Where the through road has a pavement or a
 * verge beyond its kerb, the widest class on top would hide the stem's
 * lanes under it: the cut stem is drawn once more over every fill, within
 * a small box about the T, so its lanes cross the pavement to the kerb.
 * Worked out per render, which is cheap: a short ring in blocks, projected.
 */

/** The ground this far beyond the stem's own width is masked each way along the edge, in blocks: room for a stem meeting at a slant. */
const TEE_ROOM = 4

type ClipDef = { id: string; d: string; within?: string }
/** A stem drawn again over the fills about one T, its clips each cut to a box there. */
type Overlay = { stem: MapRoad; clips: RoadClips }

/**
 * The clip paths cutting each road at true width that's the stem of a T,
 * and each road that leaves another's lane or is left by one (laneMouths),
 * by the road's id: the element's defs, and the clips each road's paths
 * are cut by. Each clip is a ring to draw outside of, taken from the page
 * even-odd; where a road is cut by several (a stem ending on a road at
 * both ends, a road with several slip roads off one side) they're chained,
 * each clip path cut by the one before, so two rings overlapping still cut.
 */
function roadClips(
  projection: Projection,
  tees: Tee<number>[],
  laneEnds: LaneEnd<number>[],
  roads: Map<number, MapRoad>,
  courses: Map<number, Point[]>,
  laidOfRoad: (road: MapRoad) => Laid | null,
): { defs: ClipDef[]; clipsOf: Map<number, RoadClips>; overlays: Overlay[] } {
  const { ppb, bounds, id } = projection
  const defs: ClipDef[] = []
  const clipsOf = new Map<number, RoadClips>()
  const overlays: Overlay[] = []
  if (!tees.length && !laneEnds.length) return { defs, clipsOf, overlays }
  // The page, and well beyond it: the clip must hold mid-zoom, when the drawing is scaled about the view.
  const across = bounds.maxX - bounds.minX
  const down = bounds.maxZ - bounds.minZ
  const page = [
    [bounds.minX - 4 * across, bounds.minZ - 4 * down],
    [bounds.maxX + 4 * across, bounds.minZ - 4 * down],
    [bounds.maxX + 4 * across, bounds.maxZ + 4 * down],
    [bounds.minX - 4 * across, bounds.maxZ + 4 * down],
  ] as Point[]
  const pageRing = pathOf(projection, page, true)
  const edge = ease(projection.zoom, 0, 2, 2, 1.2)
  const made = new Set<string>()
  /** The clip cutting outside `ring`, within `within`: made once by its id. */
  const outside = (clipId: string, ring: Point[], within: string | undefined): string => {
    if (!made.has(clipId)) {
      made.add(clipId)
      defs.push({ id: clipId, d: pageRing + pathOf(projection, ring, true), within })
    }
    return `url(#${clipId})`
  }
  /** The clips a road has so far: none, until something cuts it. */
  const clipsFor = (road: MapRoad): RoadClips => {
    const kept = clipsOf.get(road.id)
    if (kept) return kept
    const fresh: RoadClips = {}
    clipsOf.set(road.id, fresh)
    return fresh
  }

  // T-junctions: the stem cut whole at the through road's near edge.
  const boxes: { stem: MapRoad; at: Point; half: number; id: string }[] = []
  for (const tee of tees) {
    const stem = roads.get(tee.stem)
    const through = roads.get(tee.through)
    if (!stem || !through) continue
    const laid = laidOfRoad(stem)
    if (!atTrueWidth(stem, laid, ppb)) continue
    const stemCourse = courses.get(stem.id)!
    const throughCourse = courses.get(through.id)!
    if (!inBounds(bounds, tee.at) || throughCourse.length < 2) continue
    const side = teeSide(stemCourse, tee.end, throughCourse, tee.at)
    // The near edge: the through road's kerb on the stem's side where it's drawn at true width, else half its drawn width.
    const throughLaid = laidOfRoad(through)
    let offset: number
    // How far beyond the kerb the through road reaches on the stem's side: its pavement and verge there, if any.
    let beyond = 0
    if (atTrueWidth(through, throughLaid, ppb) && through.lanes) {
      const there = lanesAt(through.lanes, distanceAlong(throughCourse, tee.at))
      const kerbs = carriagewayReach(there)
      const edges = reachOf(there)
      offset = side > 0 ? kerbs.right : kerbs.left
      beyond = (side > 0 ? edges.right : edges.left) - offset
    } else offset = roadWidth(through, ppb) / 2 / ppb
    const reach = laid.width + edge / ppb + TEE_ROOM
    const ring = beyondEdge(throughCourse, tee.at, side, offset, reach)
    if (ring.length < 3) continue
    const clipId = `${id}-tee-${stem.id}-${tee.end}`
    const clips = clipsFor(stem)
    // Cut whole: the same clip at every depth, within whatever cuts the stem already.
    const clip = outside(clipId, ring, clips.carriageway)
    clips.carriageway = clip
    clips.kerbs = clip
    clips.outside = clip
    if (beyond > 0) boxes.push({ stem, at: tee.at, half: reach + beyond, id: `${clipId}-over` })
  }

  // Lane mouths: the stem cut in three depths, then the road it leaves opened part by part where the stem passes.
  type Cut = { end: LaneEnd<number>; stem: MapRoad; cut: Point[]; outsideCut: Point[]; cutTracks: number[]; cutBoundaries: number[]; cutEdge: 'left' | 'right' }
  const cutsOf = new Map<number, Cut[]>()
  for (const end of laneEnds) {
    const stem = roads.get(end.road)
    const onto = roads.get(end.onto)
    if (!stem || !onto || !onto.lanes || !inBounds(bounds, end.at)) continue
    // Only where the road left is drawn at true width: by its class, there's no lane on the page to leave.
    if (!atTrueWidth(onto, laidOfRoad(onto), ppb)) continue
    const laid = laidOfRoad(stem)
    const stemCourse = courses.get(stem.id)!
    // The stem's carriageway and its whole width either side of its line at that end: of its lanes there where it's
    // drawn at true width, else half its drawn class width.
    let reach: { left: number; right: number }
    let edges: { left: number; right: number }
    if (atTrueWidth(stem, laid, ppb) && stem.lanes) {
      const there = lanesAt(stem.lanes, end.end === 'start' ? 0 : pathLength(stemCourse))
      reach = carriagewayReach(there)
      edges = reachOf(there)
    } else {
      const half = roadWidth(stem, ppb) / 2 / ppb
      reach = { left: half, right: half }
      edges = reach
    }
    const mouth = laneMouth(end, onto, stem, reach, edges)
    if (!mouth || mouth.cut.length < 3) continue
    const clips = clipsFor(stem)
    const key = `${id}-mouth-${stem.id}-${end.end}`
    clips.carriageway = outside(`${key}-lanes`, mouth.carriageway, clips.carriageway)
    clips.kerbs = outside(`${key}-kerbs`, mouth.kerbs, clips.kerbs)
    clips.outside = outside(`${key}-outside`, mouth.outside, clips.outside)
    const cuts = cutsOf.get(onto.id) ?? []
    cuts.push({ end, stem, ...mouth })
    cutsOf.set(onto.id, cuts)
  }
  for (const [ontoId, cuts] of cutsOf) {
    const onto = roads.get(ontoId)!
    const laid = laidOfRoad(onto)!
    const clips = clipsFor(onto)
    /** The clip cutting outside every ring of the cuts that open this part, chained in order, within `base`. */
    const opened = (what: string, base: string | undefined, through: Cut[], ring: (cut: Cut) => Point[]) =>
      through.reduce<string | undefined>((within, cut) => outside(`${id}-cut-${ontoId}-${what}-${cut.stem.id}-${cut.end.end}`, ring(cut), within), base)
    // A part is drawn outside each stem's carriageway that crosses it; a stem leaving an outer lane opens only the
    // pavement and verge beyond it, one leaving an inner lane the lanes and lines it crosses too.
    const tracks = new Map<number, string>()
    for (const { index } of laid.parts) {
      const through = cuts.filter((cut) => cut.cutTracks.includes(index))
      if (through.length) tracks.set(index, opened(`t${index}`, clipOfPart(clips, laid, index), through, (cut) => cut.cut)!)
    }
    const boundaries = new Map<number, string>()
    for (const boundary of new Set(laid.kerbBoundaries)) {
      const through = cuts.filter((cut) => cut.cutBoundaries.includes(boundary))
      if (through.length) boundaries.set(boundary, opened(`b${boundary}`, clips.kerbs, through, (cut) => cut.cut)!)
    }
    // Its edge on the stem's side opens over the stem's whole width, pavements and all, so the two pavements merge.
    const edges: RoadClips['edges'] = {}
    for (const side of ['left', 'right'] as const) {
      const through = cuts.filter((cut) => cut.cutEdge === side)
      if (through.length) edges[side] = opened(`e-${side}`, clipOfEdge(clips, laid, side), through, (cut) => cut.outsideCut)
    }
    clips.tracks = tracks
    clips.boundaries = boundaries
    clips.edges = edges
  }

  // The boxes the T's stems are drawn again in, each of the stem's clips cut to the box (every T and mouth of the stem's).
  for (const box of boxes) {
    const [x, z] = box.at
    const corners: Point[] = [
      [x - box.half, z - box.half],
      [x + box.half, z - box.half],
      [x + box.half, z + box.half],
      [x - box.half, z + box.half],
    ]
    const clips = clipsOf.get(box.stem.id) ?? {}
    const boxed = new Map<string | undefined, string>()
    const inBox = (clip: string | undefined): string => {
      const kept = boxed.get(clip)
      if (kept) return kept
      const boxId = `${box.id}-${boxed.size}`
      defs.push({ id: boxId, d: pathOf(projection, corners, true), within: clip })
      const url = `url(#${boxId})`
      boxed.set(clip, url)
      return url
    }
    overlays.push({
      stem: box.stem,
      clips: {
        carriageway: inBox(clips.carriageway),
        kerbs: inBox(clips.kerbs),
        outside: inBox(clips.outside),
        tracks: clips.tracks && new Map([...clips.tracks].map(([track, clip]) => [track, inBox(clip)])),
        boundaries: clips.boundaries && new Map([...clips.boundaries].map(([boundary, clip]) => [boundary, inBox(clip)])),
        edges: clips.edges && { left: clips.edges.left && inBox(clips.edges.left), right: clips.edges.right && inBox(clips.edges.right) },
      },
    })
  }
  return { defs, clipsOf, overlays }
}

/**
 * The same width as the live map follows it mid-zoom (./projection.ts →
 * steadyWidth): a road widens and narrows as each zoom it passes through
 * would draw it, its blocks within its floor and ceiling, so it lands on
 * its settled width without a jump. `plus` px are added and the whole is
 * taken `times` over, never under `least`; dashes are so many widths.
 */
const roadSteady = (
  road: MapRoad,
  ppb: number,
  how: { plus?: number; times?: number; least?: number } = {},
  dash?: readonly number[],
) => {
  const style = ROAD_STYLES[road.kind]
  return steadyWidth({ min: style.minPx, base: style.blocks * ppb, max: style.maxPx, ...how }, dash)
}

/** Whether a course reads left to right as drawn; a name along it is set the other way otherwise. */
const forwards = (projection: Projection, course: Point[]) =>
  projection.project(course[course.length - 1])[0] >= projection.project(course[0])[0]

/** Between two values as the zoom runs from `from` to `to`, held outside. */
const ease = (zoom: number, from: number, to: number, a: number, b: number) =>
  a + (b - a) * Math.min(1, Math.max(0, (zoom - from) / (to - from)))

/** The roads on the page, in drawing order: the widest class last, so it lies on top at a crossing. */
function onPage(projection: Projection, roads: MapRoad[]) {
  const courses = new Map(roads.map((road) => [road.id, roadPoints(road)]))
  const visible = roads.filter((road) => {
    const b = boundsOf(courses.get(road.id)!)
    return b && boundsTouch(b, projection.bounds)
  })
  return {
    courses,
    ordered: ROAD_ORDER.flatMap((kind) => visible.filter((road) => road.kind === kind)),
  }
}

const nameSize = (zoom: number) => (zoom >= 1.5 ? 12 : 11)

/** Where along a road its name may sit, best first: the middle, then either side of it. */
const OFFSETS = [0.5, 0.38, 0.62, 0.26, 0.74]

/**
 * Finds each road's name a spot along it, the widest class first, once
 * the road is long enough on the page to carry it; part of the label plan
 * (./labels.ts). Names show from street scale.
 */
export function placeRoadNames(
  projection: Projection,
  roads: MapRoad[],
  placer: LabelPlacer,
): Map<number, RoadName> {
  const placed = new Map<number, RoadName>()
  const { zoom, ppb } = projection
  if (zoom < -0.5) return placed
  const fontSize = nameSize(zoom)
  const { courses, ordered } = onPage(projection, roads)
  for (const road of [...ordered].reverse()) {
    if (!road.name) continue
    const course = courses.get(road.id)!
    const width = textWidth(road.name, fontSize)
    if (ppb * pathLength(course) < width + 40) continue
    for (const offset of OFFSETS) {
      const [x, y] = projection.project(pointAlong(course, offset))
      if (placer.tryClaim({ x: x - width / 2, y: y - fontSize, width, height: fontSize * 2 })) {
        placed.set(road.id, { offset })
        break
      }
    }
  }
  return placed
}

/**
 * Roads the way a road map draws them: every casing first, then every fill,
 * so two roads that meet merge at the junction instead of one crossing the
 * other; the widest class on top. Widths follow the zoom with a floor, so
 * a lane is a hairline from afar and a proper street up close. Casings and
 * fills are drawn solid and then washed over the ground together, as one
 * layer at one opacity: a street reads as a see-through white ribbon with a
 * faint edge, the road as built showing through it, rather than a white
 * strip (fading the fills alone let the grey casing show through them).
 * Thin lines far out keep a little more ink; the casing thins to a faint
 * edge up close, so a street there is a ribbon, not a pill. A curved road follows its
 * course (src/maps/geo.ts → roadCourse). A name runs along the line where
 * the plan found it room.
 */
export function RoadsLayer({ projection, roads, labels, selected, onSelect, part, beside }: Props) {
  const { ppb, zoom, id } = projection
  const interactive = Boolean(onSelect)
  const { courses, ordered } = onPage(projection, roads)
  const paths = new Map(ordered.map((road) => [road.id, pathOf(projection, courses.get(road.id)!)]))
  // The roads with lanes, laid along their courses (kept from one render to the next), where they're drawn at true width.
  const laids = new Map(ordered.map((road) => [road.id, laidOf(road, courses.get(road.id)!)]))
  const trueOf = (road: MapRoad): Laid | null => {
    const laid = laids.get(road.id) ?? null
    return atTrueWidth(road, laid, ppb) ? laid : null
  }
  // A wash at every zoom: a little more ink for hairlines far out, more ground showing up close.
  const wash = zoom <= -1 ? ease(zoom, -4, -1, 0.78, 0.55) : ease(zoom, -1, 2, 0.55, 0.42)
  const edge = ease(zoom, 0, 2, 2, 1.2)
  const fontSize = nameSize(zoom)
  // The roads under construction, cut into what's done and what's still open: `done` is all of a finished road.
  const works = new Map(ordered.map((road) => [road.id, worksOf(road, courses.get(road.id)!)]))
  const joined = (pieces: Point[][]) => pieces.map((piece) => pathOf(projection, piece)).join('')
  const done = new Map(ordered.map((road) => [road.id, works.get(road.id) ? joined(works.get(road.id)!.done) : paths.get(road.id)!]))
  // The waterways drawn as wide as they are: those with widths, once that's wider here than their class's line.
  const wideOf = (road: MapRoad, course: Point[]) => {
    const water = watersOf(road, course)
    return water && water.widest * ppb > roadWidth(road, ppb) ? water : null
  }
  const waters = new Map(ordered.map((road) => [road.id, wideOf(road, courses.get(road.id)!)]))
  // Those of them that meet, made one surface: with all the wide ones of the map, on the page or off it, and those
  // drawn by another layer, always in one order, so it's worked out once for both and not again as the map is moved.
  const wide =
    part === 'names'
      ? []
      : [...roads.map((road) => ({ road, course: courses.get(road.id)! })), ...(beside ?? []).map((road) => ({ road, course: roadPoints(road) }))]
          .flatMap(({ road, course }) => {
            const water = road.kind === 'canal' && road.widths ? wideOf(road, course) : null
            return water ? [{ road, water }] : []
          })
          .sort((a, b) => a.road.id - b.road.id)
  const joinedWaters = wide.length ? joinedOf(wide.map(({ road }) => road), wide.map(({ water }) => water)) : new Map<number, Joined>()
  const wideById = new Map(wide.map((entry, i) => [i, entry]))
  // What's cut out of a river's own water: the beds still dry of the rivers that have the ground where they overlap.
  // And out of the ring about the one chosen: all of those rivers. Black on white, over the page.
  const page = (() => {
    const { minX, maxX, minZ, maxZ } = projection.bounds
    const [[x1, y1], [x2, y2]] = [projection.project([minX, minZ]), projection.project([maxX, maxZ])]
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }
  })()
  // A river drawn by another layer isn't under this one's paint to cover or to be one layer with: all of it is
  // cut out of the water here, and out of the beds too.
  const elsewhere = new Set((beside ?? []).map((road) => road.id))
  const cuts = new Map<number, { beds: string; all: string; corners: string; apart: string }>()
  for (const road of ordered) {
    const over = waters.get(road.id) ? (joinedWaters.get(road.id)?.over ?? []) : []
    if (!over.length) continue
    const others = over.flatMap((index) => wideById.get(index) ?? [])
    const whole = (other: (typeof others)[number]) => pathOf(projection, other.water.whole, true)
    const apart = others.filter((other) => elsewhere.has(other.road.id)).map(whole).join('')
    cuts.set(road.id, {
      beds: others.flatMap((other) => (elsewhere.has(other.road.id) ? [] : other.water.open.map((bed) => pathOf(projection, bed.ring, true)))).join('') + apart,
      all: others.map(whole).join(''),
      corners: (joinedWaters.get(road.id)?.fillets ?? []).map((fillet) => pathOf(projection, fillet.ring, true)).join(''),
      apart,
    })
  }
  /** The cut of a path of a river's: set on each path and not on a group of them, since mid-zoom the editor's are moved one by one, and a cut set on a path moves with it. */
  const maskOf = (road: MapRoad, cut: 'beds' | 'apart') => (cuts.get(road.id)?.[cut] ? `url(#${id}-${cut}-${road.id})` : undefined)
  // Which open stretch of a road fades out, by its place among the open ones, and the paint that fades it: a colour
  // run out to nothing from the stretch's near end to its far one, made as it's asked for and set in the defs below.
  const fading = new Map(
    ordered.map((road) => {
      if (!road.openEnded || !road.built) return [road.id, null]
      const length = pathLength(courses.get(road.id)!)
      const open = openStretches(road.built, length)
      return [road.id, new Map(fadingOf(road, length).map(({ stretch, towards }) => [open.findIndex((other) => other[0] === stretch[0]), towards]))]
    }),
  )
  const fades: { id: string; colour: string; from: [number, number]; to: [number, number] }[] = []
  const paint = (road: MapRoad, index: number, piece: Point[], colour: string): string => {
    const towards = fading.get(road.id)?.get(index)
    if (!towards || piece.length < 2) return colour
    const [near, far] = towards === 'end' ? [piece[0], piece[piece.length - 1]] : [piece[piece.length - 1], piece[0]]
    const fade = { id: `${id}-fade-${fades.length}`, colour, from: projection.project(near), to: projection.project(far) }
    fades.push(fade)
    return `url(#${fade.id})`
  }
  const rivers = ordered.flatMap((road) => {
    const water = waters.get(road.id)
    return water ? [{ road, water, join: joinedWaters.get(road.id) }] : []
  })
  const chosen = selected != null ? ordered.find((road) => road.id === selected) : null
  const chosenTrue = chosen ? trueOf(chosen) : null
  const chosenWater = chosen ? waters.get(chosen.id) : null
  // The bridges on the page, once the roads are wide enough for one to be seen passing over another.
  const byId = new Map(roads.map((road) => [road.id, road]))
  const laidOfRoad = (road: MapRoad) => laids.get(road.id) ?? laidOf(road, courses.get(road.id)!)
  const bridges =
    part === 'names'
      ? []
      : overpassesAmong(roads).flatMap((bridge) => {
          const over = byId.get(Number(bridge.over))
          const under = byId.get(Number(bridge.under))
          if (!over || !under || !inBounds(projection.bounds, bridge.at)) return []
          // Water doesn't pass over water: two waterways that cross meet (src/maps/confluence.ts).
          if (over.kind === 'canal' && under.kind === 'canal') return []
          const overTrue = trueOf(over)
          const course = courses.get(over.id)!
          // No deck where the road that would pass over isn't there yet.
          if (over.built) {
            const at = distanceAlong(course, bridge.at)
            if (openStretches(over.built, pathLength(course)).some(([from, to]) => at >= from && at <= to)) return []
          }
          const overWidth = drawnWidthAt(over, laidOfRoad(over), course, ppb, bridge.at)
          const underWidth = drawnWidthAt(under, laidOfRoad(under), courses.get(under.id)!, ppb, bridge.at)
          if (underWidth < 3) return []
          // The deck spans the road under it and a little more each way; its fill runs on past the deck's ends, so only
          // the deck's long edges show, as two bars across the road below. A road at true width takes a deck as wide
          // as it is there, about its middle, and its lanes drawn again along the deck, as they stand that far along.
          const reach = (underWidth / 2 + edge + overWidth / 2 + 2) / ppb
          const along = overTrue ? pieceAround(course, bridge.at, reach + (DECK + 2) / ppb) : null
          return [
            {
              over,
              deck: pathOf(projection, pieceAround(overTrue ? overTrue.middle : course, bridge.at, reach)),
              fill: along ? null : pathOf(projection, pieceAround(course, bridge.at, reach + (DECK + 2) / ppb)),
              lanes: along && over.lanes ? laneAreas(along, over.lanes, distanceAlong(course, along[0])) : null,
              width: overWidth,
              steady: !overTrue,
            },
          ]
        })
  // The Ts and the lane mouths among the roads: each stem at true width is cut at the through road's near edge, and
  // where a road leaves another's lane the two are cut to meet.
  const { defs: clips, clipsOf, overlays } =
    part === 'names'
      ? { defs: [], clipsOf: new Map<number, RoadClips>(), overlays: [] }
      : roadClips(projection, teesAmong(roads), laneEndsAmong(roads), byId, courses, laidOfRoad)

  return (
    <g className="az-roads">
      {chosen && part !== 'names' ? (
        chosenWater ? (
          // A waterway as wide as it is, ringed about both banks.
          <g fill="none" stroke={GROUND.saffron} strokeLinejoin="round" strokeOpacity={0.9} strokeWidth={6}>
            <path d={pathOf(projection, chosenWater.whole, true)} mask={cuts.get(chosen.id)?.all ? `url(#${id}-ring-cut)` : undefined} />
            <path d={(joinedWaters.get(chosen.id)?.fillets ?? []).map((fillet) => pathOf(projection, fillet.curve)).join('')} />
          </g>
        ) : chosenTrue ? (
          // A road at true width is ringed, the ring's inner half under its fills.
          <path
            d={pathOf(projection, chosenTrue.outline, true)}
            fill="none"
            stroke={GROUND.saffron}
            strokeLinejoin="round"
            strokeOpacity={0.9}
            strokeWidth={6}
          />
        ) : (
          <path
            d={paths.get(chosen.id)}
            fill="none"
            stroke={GROUND.saffron}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.9}
            strokeWidth={roadWidth(chosen, ppb) + 6}
            {...roadSteady(chosen, ppb, { plus: 6 })}
          />
        )
      ) : null}
      {/* Solid inside, washed as one: roads meeting merge, and nothing shows through a fill but the ground. */}
      {part === 'names' ? null : (
        <g className="az-road-body" opacity={wash}>
          {clips.length ? (
            <defs>
              {clips.map((clip) => (
                <clipPath clipPath={clip.within} id={clip.id} key={clip.id}>
                  <path clipRule="evenodd" d={clip.d} />
                </clipPath>
              ))}
            </defs>
          ) : null}
          <g className="az-road-casings">
            {ordered.map((road) => {
              const style = ROAD_STYLES[road.kind]
              if (!style.casing) return null
              // A waterway as wide as it is has banks, drawn with its water.
              if (waters.get(road.id)) return null
              const laid = trueOf(road)
              const pieces = works.get(road.id)
              const casing = style.casing
              if (laid)
                return (pieces?.laid ?? [laid]).map((piece, i) => (
                  <TrueEdges casing={casing} clips={clipsOf.get(road.id)} edge={edge} key={`${road.id}-${i}`} laid={piece} projection={projection} />
                ))
              const width = roadWidth(road, ppb)
              // The open stretches' casing in the fill's own dashes, which are counted in the fill's widths.
              const dash = openDash(width).map((n) => (n * width) / (width + edge))
              return (
                <g key={road.id}>
                  <path
                    clipPath={clipsOf.get(road.id)?.kerbs}
                    d={done.get(road.id)}
                    fill="none"
                    stroke={casing}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={width + edge}
                    {...roadSteady(road, ppb, { plus: edge })}
                  />
                  {pieces?.open.map((piece, i) => (
                    <path
                      clipPath={clipsOf.get(road.id)?.kerbs}
                      d={pathOf(projection, piece)}
                      fill="none"
                      key={i}
                      stroke={paint(road, i, piece, casing)}
                      strokeDasharray={openDash(width)
                        .map((n) => n * width)
                        .join(' ')}
                      strokeLinejoin="round"
                      strokeWidth={width + edge}
                      {...roadSteady(road, ppb, { plus: edge }, dash)}
                    />
                  ))}
                </g>
              )
            })}
          </g>
          <g className="az-road-fills">
            {/*
              The waterways as wide as they are, under the roads. What's still to be dug first: the beds they will
              take, dry and pale, all of them as one layer, so two that overlap are one bed and no darker for it
              (their banks are marked over the wash, below). Then the water, over the beds; then its banks.
            */}
            {rivers.length ? (
              <>
                <g opacity={0.45}>
                  {rivers.map(({ road, water, join }) => (
                    <g key={road.id}>
                      {water.open.map((bed, i) => (
                        <path d={pathOf(projection, bed.ring, true)} fill={paint(road, i, [bed.left[0], bed.left[bed.left.length - 1]], GROUND.sand)} key={i} mask={maskOf(road, 'apart')} stroke="none" />
                      ))}
                      {join?.fillets.map((fillet, i) =>
                        fillet.state === 'open' ? <path d={pathOf(projection, fillet.ring, true)} fill={GROUND.sand} key={`corner-${i}`} mask={maskOf(road, 'apart')} {...seamless(GROUND.sand)} /> : null,
                      )}
                    </g>
                  ))}
                </g>
                {rivers.map(({ road, water, join }) => (
                  <g
                    key={road.id}
                    className={interactive ? 'az-hit' : undefined}
                    onClick={onSelect ? () => onSelect(road) : undefined}
                    style={interactive ? { cursor: 'pointer' } : undefined}
                  >
                    {/* The whole of it, bank to bank, takes the click. */}
                    {interactive ? <path d={pathOf(projection, water.whole, true)} fill="transparent" stroke="none" /> : null}
                    {/* Its water, but for where a river that has the ground there is still dry. */}
                    {water.done.map((reach, i) => (
                      <path d={pathOf(projection, reach.ring, true)} fill={ROAD_STYLES[road.kind].fill} key={i} mask={maskOf(road, 'beds')} stroke="none" />
                    ))}
                    {join?.fillets.map((fillet, i) =>
                      fillet.state === 'done' ? <path d={pathOf(projection, fillet.ring, true)} fill={ROAD_STYLES[road.kind].fill} key={`corner-${i}`} {...seamless(ROAD_STYLES[road.kind].fill)} /> : null,
                    )}
                  </g>
                ))}
                {/* The water's banks, and its edge against a dry bed: over all the water, so none of it lies on a bank. */}
                {rivers.map(({ road, join }) => {
                  const style = ROAD_STYLES[road.kind]
                  const lines = [
                    ...(join?.banks ?? []).filter((bank) => bank.edge || bank.state === 'done').map((bank) => pathOf(projection, bank.points)),
                    ...(join?.fillets ?? []).filter((fillet) => fillet.state === 'done').map((fillet) => pathOf(projection, fillet.curve)),
                  ].join('')
                  return lines ? (
                    <path d={lines} fill="none" key={`banks-${road.id}`} pointerEvents="none" stroke={style.casing ?? GROUND.whitewash} strokeLinecap="round" strokeLinejoin="round" strokeWidth={edge} />
                  ) : null
                })}
              </>
            ) : null}
            {ordered.map((road) => {
              const style = ROAD_STYLES[road.kind]
              const width = roadWidth(road, ppb)
              if (waters.get(road.id)) return null
              const laid = trueOf(road)
              if (laid) {
                return (
                  <g
                    key={road.id}
                    className={interactive ? 'az-hit' : undefined}
                    onClick={onSelect ? () => onSelect(road) : undefined}
                    style={interactive ? { cursor: 'pointer' } : undefined}
                  >
                    {/* The whole road, kerb to kerb, takes the click. */}
                    {interactive ? <path clipPath={clipsOf.get(road.id)?.outside} d={pathOf(projection, laid.outline, true)} fill="transparent" stroke="none" /> : null}
                    {(works.get(road.id)?.laid ?? [laid]).map((piece, i) => (
                      <TrueRoad areas={piece} clips={clipsOf.get(road.id)} key={i} marks={piece.marks} projection={projection} style={style} />
                    ))}
                    {/* What's still to come: the ground it will take, faintly; its outline is drawn over the wash, below. */}
                    {works.get(road.id)?.outlines.map((outline, i) => (
                      <path clipPath={clipsOf.get(road.id)?.outside} d={pathOf(projection, outline, true)} fill={style.fill} fillOpacity={0.3} key={`open-${i}`} stroke="none" />
                    ))}
                  </g>
                )
              }
              const open = works.get(road.id)?.open
              return (
                <g
                  key={road.id}
                  className={interactive ? 'az-hit' : undefined}
                  onClick={onSelect ? () => onSelect(road) : undefined}
                  style={interactive ? { cursor: 'pointer' } : undefined}
                >
                  {/* A wide, invisible stroke makes a thin road easy to click. */}
                  {interactive ? (
                    <path
                      clipPath={clipsOf.get(road.id)?.outside}
                      d={paths.get(road.id)}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(width + 2, 12)}
                      {...roadSteady(road, ppb, { plus: 2, least: 12 })}
                    />
                  ) : null}
                  {open?.map((piece, i) => (
                    <path
                      clipPath={clipsOf.get(road.id)?.carriageway}
                      d={pathOf(projection, piece)}
                      fill="none"
                      key={i}
                      stroke={paint(road, i, piece, style.fill)}
                      strokeDasharray={openDash(width)
                        .map((n) => n * width)
                        .join(' ')}
                      strokeLinejoin="round"
                      strokeWidth={width}
                      {...roadSteady(road, ppb, {}, openDash(width))}
                    />
                  ))}
                  <path
                    clipPath={clipsOf.get(road.id)?.carriageway}
                    d={done.get(road.id)}
                    fill="none"
                    stroke={style.fill}
                    strokeDasharray={
                      style.dash ? style.dash.map((n) => n * width).join(' ') : undefined
                    }
                    strokeLinecap={style.dash ? 'butt' : 'round'}
                    strokeLinejoin="round"
                    strokeWidth={width}
                    {...roadSteady(road, ppb, {}, style.dash)}
                  />
                  {style.over ? (
                    <path
                      clipPath={clipsOf.get(road.id)?.carriageway}
                      d={done.get(road.id)}
                      fill="none"
                      stroke={style.over.colour}
                      strokeDasharray={style.over.dash.map((n) => n * width).join(' ')}
                      strokeWidth={width * 0.45}
                      {...roadSteady(road, ppb, { times: 0.45 }, style.over.dash)}
                    />
                  ) : null}
                </g>
              )
            })}
          </g>
          {/*
            A bridge: the road passing over is drawn again across the one under it, on a deck wider than its casing,
            whose edges, shaded, cut across the road below. A kind drawn without a casing gets a whitewash deck, and
            a dashed kind a solid run over it.
          */}
          {/* A T's stem again over the fills, about the T: its lanes across the through road's pavement to the kerb. */}
          {overlays.length ? (
            <g className="az-road-tees" pointerEvents="none">
              {overlays.map(({ stem, clips: boxed }) => {
                const style = ROAD_STYLES[stem.kind]
                const laid = trueOf(stem)
                if (!laid) return null
                return (
                  <g key={boxed.carriageway}>
                    {style.casing ? <TrueEdges casing={style.casing} clips={boxed} edge={edge} laid={laid} projection={projection} /> : null}
                    <TrueRoad areas={laid} clips={boxed} marks={laid.marks} projection={projection} style={style} />
                  </g>
                )
              })}
            </g>
          ) : null}
          {bridges.length ? (
            <g className="az-road-bridges" pointerEvents="none">
              {bridges.map(({ over, deck, fill, lanes, width, steady }) => {
                const style = ROAD_STYLES[over.kind]
                // A deck at true width is as wide as the road, in blocks: it scales with the ground mid-zoom.
                const deckSteady = steady ? roadSteady(over, ppb, { plus: DECK }) : steadyWidth({ min: 0, base: width, max: 1e6, plus: DECK })
                return (
                  <g key={over.id + deck}>
                    <path
                      d={deck}
                      fill="none"
                      stroke={style.casing ?? GROUND.whitewash}
                      strokeLinecap="butt"
                      strokeLinejoin="round"
                      strokeWidth={width + DECK}
                      {...deckSteady}
                    />
                    <path
                      d={deck}
                      fill="none"
                      stroke={GROUND.ink}
                      strokeLinecap="butt"
                      strokeLinejoin="round"
                      strokeOpacity={DECK_SHADE}
                      strokeWidth={width + DECK}
                      {...deckSteady}
                    />
                    {lanes && over.lanes ? (
                      <TrueRoad areas={lanes} projection={projection} style={style} />
                    ) : fill ? (
                      <path
                        d={fill}
                        fill="none"
                        stroke={style.fill}
                        strokeLinecap="butt"
                        strokeLinejoin="round"
                        strokeWidth={width}
                        {...roadSteady(over, ppb)}
                      />
                    ) : null}
                  </g>
                )
              })}
            </g>
          ) : null}
        </g>
      )}
      {/*
        What's still to come at true width, marked out over the wash, pale under the colour as a place's outline is, or
        it would be lost on the ground: a road's outline, dashed, with nothing laid in it yet; a waterway's two banks.
      */}
      {part === 'names'
        ? null
        : ordered.map((road) => {
            const style = ROAD_STYLES[road.kind]
            const water = waters.get(road.id)
            const outlines = trueOf(road) ? works.get(road.id)?.outlines : null
            const marked = { fill: 'none', strokeDasharray: '7 5', strokeLinejoin: 'round' as const }
            if (water) {
              // The banks of what's still to be dug, where no other river lies; and the corners of a dry mouth.
              const join = joinedWaters.get(road.id)
              const dry = (join?.banks ?? []).filter((bank) => bank.state === 'open' && !bank.edge)
              const corners = (join?.fillets ?? []).filter((fillet) => fillet.state === 'open').map((fillet) => pathOf(projection, fillet.curve)).join('')
              if (!dry.length && !corners) return null
              return (
                <g className="az-road-open" key={road.id} pointerEvents="none">
                  {dry.map((bank, i) => (
                    <g key={i}>
                      <path d={pathOf(projection, bank.points)} {...marked} stroke={paint(road, bank.piece, bank.points, GROUND.whitewash)} strokeOpacity={0.8} strokeWidth={3.5} />
                      <path d={pathOf(projection, bank.points)} {...marked} stroke={paint(road, bank.piece, bank.points, style.fill)} strokeWidth={1.5} />
                    </g>
                  ))}
                  {corners ? (
                    <>
                      <path d={corners} {...marked} stroke={GROUND.whitewash} strokeOpacity={0.8} strokeWidth={3.5} />
                      <path d={corners} {...marked} stroke={style.fill} strokeWidth={1.5} />
                    </>
                  ) : null}
                </g>
              )
            }
            if (!outlines?.length) return null
            const d = outlines.map((outline) => pathOf(projection, outline, true)).join('')
            return (
              <g className="az-road-open" clipPath={clipsOf.get(road.id)?.outside} key={road.id} pointerEvents="none">
                <path d={d} {...marked} stroke={GROUND.whitewash} strokeOpacity={0.75} strokeWidth={3.5} />
                <path d={d} {...marked} stroke={style.casing ?? style.fill} strokeWidth={1.5} />
              </g>
            )
          })}
      {/* What's cut out of a river's water, and out of the ring about the one chosen. */}
      {cuts.size ? (
        <defs>
          {[...cuts].flatMap(([road, cut]) => [
            cut.beds ? (
              <mask height={page.height} id={`${id}-beds-${road}`} key={road} maskUnits="userSpaceOnUse" width={page.width} x={page.x} y={page.y}>
                <rect fill="#fff" height={page.height} width={page.width} x={page.x} y={page.y} />
                <path d={cut.beds} fill="#000" />
              </mask>
            ) : null,
            cut.apart ? (
              <mask height={page.height} id={`${id}-apart-${road}`} key={`apart-${road}`} maskUnits="userSpaceOnUse" width={page.width} x={page.x} y={page.y}>
                <rect fill="#fff" height={page.height} width={page.width} x={page.x} y={page.y} />
                <path d={cut.apart} fill="#000" />
              </mask>
            ) : null,
            chosen?.id === road ? (
              <mask height={page.height} id={`${id}-ring-cut`} key="ring" maskUnits="userSpaceOnUse" width={page.width} x={page.x} y={page.y}>
                <rect fill="#fff" height={page.height} width={page.width} x={page.x} y={page.y} />
                <path d={cut.all} fill="#000" />
                {/* And where a mouth is rounded: there the ring runs along the curve. */}
                <path d={cut.corners} fill="#000" stroke="#000" strokeLinejoin="round" strokeWidth={6} />
              </mask>
            ) : null,
          ])}
        </defs>
      ) : null}
      {/* The paints that fade an open stretch out towards the end nobody has decided on: asked for above, so set last. */}
      {fades.length ? (
        <defs>
          {fades.map((fade) => (
            <linearGradient gradientUnits="userSpaceOnUse" id={fade.id} key={fade.id} x1={fade.from[0]} x2={fade.to[0]} y1={fade.from[1]} y2={fade.to[1]}>
              <stop offset={0} stopColor={fade.colour} />
              <stop offset={0.35} stopColor={fade.colour} stopOpacity={0.8} />
              <stop offset={1} stopColor={fade.colour} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
      ) : null}
      {labels?.size && part !== 'roads' ? (
        <g className="az-road-names">
          {ordered.map((road) => {
            const name = labels.get(road.id)
            if (!name || !road.name) return null
            const course = courses.get(road.id)!
            // Set left to right; a course drawn the other way is read backwards.
            const ahead = forwards(projection, course)
            const pathId = `${id}-road-${road.id}`
            // Along the road itself, so it can't be scaled back as a whole mid-zoom: its type is, instead.
            return (
              <g key={road.id} {...named(projection, 'road', road.id)}>
                <defs>
                  <path
                    d={pathOf(projection, ahead ? course : [...course].reverse())}
                    id={pathId}
                  />
                </defs>
                <text
                  className="font-body"
                  dy="0.36em"
                  fill={GROUND.ink}
                  fontSize={fontSize}
                  fontWeight={600}
                  letterSpacing={0.4}
                  {...halo(GROUND.whitewash, 3)}
                  {...steadyType(fontSize, 0.4, 3)}
                >
                  <textPath
                    href={`#${pathId}`}
                    startOffset={`${((ahead ? name.offset : 1 - name.offset) * 100).toFixed(1)}%`}
                    textAnchor="middle"
                  >
                    {road.name}
                  </textPath>
                </text>
              </g>
            )
          })}
        </g>
      ) : null}
    </g>
  )
}
