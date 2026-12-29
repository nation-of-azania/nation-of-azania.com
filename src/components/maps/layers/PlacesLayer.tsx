import { ALL_FROM, PIN, pinScale, showing, type Before } from '@/maps/crowd'
import type { MapPlace } from '@/maps/data'
import { PlaceGlyph } from '@/maps/icons'
import { AREA_COLOURS, GROUND, GROUP_COLOURS } from '@/maps/palette'
import { PLACE_CATEGORIES } from '@/maps/registry'

import {
  gated,
  halo,
  inBounds,
  kept,
  labelBeside,
  LabelPlacer,
  LIVE_CLOSE_IN,
  liveOf,
  livePlan,
  named,
  pathOf,
  textWidth,
  upright,
  type Live,
  type Projection,
  type Rect,
} from './projection'
import { shownName, type Target } from './PressLayer'

type Props = {
  projection: Projection
  places: MapPlace[]
  /** The pins as the plan has them (./labels.ts), those waiting for a closer zoom among them. */
  pins: PlacedPin[]
  /** Where the plan put each place's name (./labels.ts); none without it. */
  labels?: Map<number, PlaceName>
  selected?: number | null
  /** Whether its pins answer to a press (./PressLayer.tsx, by placeTargets). */
  interactive?: boolean
}

/** How many levels ahead of the drawing a pin is held ready, hidden, to come in mid-zoom, and how many at most. */
const READY = { levels: 1.25, most: 120 }

/** Names show from this zoom. */
const NAMED_FROM = 0.5

/** The colour a place's area (its outline) is drawn in: the one chosen for it, else its category's. */
export const areaColourOf = (place: Pick<MapPlace, 'category' | 'areaColour'>): string =>
  place.areaColour ? AREA_COLOURS[place.areaColour].ink : placeColour(place)

export const placeColour = (place: Pick<MapPlace, 'category'>) =>
  GROUP_COLOURS[PLACE_CATEGORIES[place.category]?.group ?? 'other']

/** A pin as it will be drawn: the place, where, how big, its own spot, and the zoom it shows from. */
export type PlacedPin = {
  place: MapPlace
  x: number
  y: number
  scale: number
  /** The place's own spot, which the pin stands a little off where it has no room there. */
  at: [number, number]
  from: number
  /** Not shown yet: held ready, hidden, for the live map to bring in as it zooms. */
  waiting: boolean
}

/** A place's name, placed: the text's anchor and position, the box it takes, and how it may move mid-gesture on the live map's own canvas. */
export type PlaceName = { anchor: 'start' | 'middle' | 'end'; tx: number; ty: number; box: Rect; live?: Live }

/**
 * Where the pins go at this zoom, before anything is drawn: those with
 * room (src/maps/crowd.ts), the place open first, whatever the crowd, then
 * in the places' order; and on the live map, those that come next, held
 * ready. `all` is the whole list, by which who has room is reckoned,
 * whichever of it `places` draws. For the label plan (./labels.ts), which
 * hands them on to the drawing, so names never land on a pin.
 */
export function placePins(
  projection: Projection,
  places: MapPlace[],
  { selected = null, all = places, ...before }: { selected?: number | null; all?: MapPlace[] } & Before = {},
): PlacedPin[] {
  const { zoom, bounds } = projection
  const picked = selected === null ? before.picked : new Set([...(before.picked ?? []), selected])
  const scale = pinScale(zoom)
  const pins: PlacedPin[] = []
  const next: PlacedPin[] = []
  for (const { place, from, off } of showing(places, all, { ...before, picked })) {
    const waiting = from > zoom
    if ((waiting && (!projection.names || from > zoom + READY.levels)) || !inBounds(bounds, place.point)) continue
    const at = projection.project(place.point)
    const [dx, dy] = zoom >= ALL_FROM ? off : [0, 0]
    const chosen = place.id === selected
    const pin = { place, x: at[0] + dx, y: at[1] + dy, scale: chosen ? scale * 1.2 : scale, at, from, waiting }
    if (waiting) next.push(pin)
    else if (chosen) pins.unshift(pin)
    else pins.push(pin)
  }
  return next.length > READY.most ? [...pins, ...next.sort((a, b) => a.from - b.from).slice(0, READY.most)] : [...pins, ...next]
}

/** The box a pin takes, which no label may cover. */
export const pinRect = ({ x, y, scale }: PlacedPin): Rect => {
  const r = PIN * scale + 1
  return { x: x - r, y: y - r, width: r * 2, height: r * 2 }
}

/** What a press on the places opens: a pin or its name, its place; one that isn't shown, nothing. */
export const placeTargets = (pins: PlacedPin[], names: Map<number, PlaceName>): Target[] =>
  pins.flatMap(({ place, x, y, scale, waiting }) => {
    if (waiting) return []
    const name = names.get(place.id)
    return {
      pick: { selection: { kind: 'place', id: place.id } },
      mark: { x, y, r: PIN * scale },
      name: name ? shownName({ ...name.box, live: name.live }) : null,
    }
  })

/** The outline of a place under construction: dashed, its casing with it. */
const BUILDING_DASH = '7 5'

/** From here in a building's outline is drawn, whether its pin has room yet or not: it's the building, there to be pressed. */
const OUTLINED_FROM = 1

/**
 * The ground of the buildings drawn, which opens its place too: under the
 * roads, whose own presses come first, and the smallest on top, so a stall
 * in a market isn't lost to it.
 */
export function PlaceGrounds({ projection, places, onSelect }: { projection: Projection; places: MapPlace[]; onSelect: (place: MapPlace) => void }) {
  if (projection.zoom < OUTLINED_FROM) return null
  const span = ({ outline }: MapPlace) => {
    const xs = outline!.map(([x]) => x)
    const zs = outline!.map(([, z]) => z)
    return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs))
  }
  return places
    .filter((place) => place.outline && inBounds(projection.bounds, place.point))
    .sort((a, b) => span(b) - span(a))
    .map((place) => (
      <path
        className="az-hit"
        d={pathOf(projection, place.outline!, true)}
        fill="transparent"
        key={place.id}
        onClick={() => onSelect(place)}
        stroke="none"
        style={{ cursor: 'pointer' }}
      />
    ))
}

/**
 * Finds each place's name a spot beside its pin — to the right, else the
 * left, below or above — close in; part of the label plan (./labels.ts).
 * The selected place keeps its name whatever the crowd.
 */
export function placePlaceNames(
  projection: Projection,
  pins: PlacedPin[],
  placer: LabelPlacer,
  selected: number | null = null,
): Map<number, PlaceName> {
  const placed = new Map<number, PlaceName>()
  if (projection.zoom < NAMED_FROM) return placed
  const live = livePlan(projection) && LIVE_CLOSE_IN
  const fontSize = 12
  for (const { place, x, y, scale, waiting } of pins) {
    if (waiting) continue
    const width = textWidth(place.name, fontSize)
    const candidates = (['right', 'left', 'below', 'above'] as const).map((side) =>
      labelBeside(x, y, width, fontSize, side, PIN * scale + 4),
    )
    const rank = placer.rank()
    const chosen = place.id === selected
    const spot = placer.tryPlace(candidates) ?? (chosen ? candidates[0] : null)
    if (!spot) continue
    const box = { x: spot.x, y: spot.y, width: spot.width, height: spot.height }
    // Azania's own (class 1); the chosen place's name is kept whatever the crowd.
    const facts = live ? liveOf(candidates, candidates.indexOf(spot), rank, [NAMED_FROM, 99], chosen ? 0 : 1, { force: chosen || undefined }) : undefined
    placed.set(place.id, { anchor: spot.anchor, tx: spot.tx, ty: spot.ty, box, live: facts })
  }
  return placed
}

/**
 * A place's pin: a disc in its group's colour with the category's glyph in
 * whitewash, ringed in whitewash so it stands off the ground. Exported for
 * the legend and the search list, which draw the same pin small. A place
 * under construction is the same pin in outline: a pale disc, its glyph and
 * a dashed rim in the colour, as a plan is drawn before the thing is
 * there. Told by its shape, not its colour, and still a shop or a park.
 */
export function PlacePin({
  place,
  x,
  y,
  scale = 1,
  selected = false,
}: {
  place: Pick<MapPlace, 'category'> & { underConstruction?: boolean }
  x: number
  y: number
  scale?: number
  selected?: boolean
}) {
  const r = PIN * scale
  const colour = placeColour(place)
  const building = place.underConstruction === true
  return (
    <g transform={`translate(${x} ${y})`}>
      {selected ? <circle fill="none" r={r + 4} stroke={GROUND.saffron} strokeWidth={3} /> : null}
      {building ? (
        <>
          <circle fill={GROUND.whitewash} r={r + 0.75 * scale} />
          <circle fill="none" r={r - 1.25 * scale} stroke={colour} strokeDasharray={`${3.2 * scale} ${2.4 * scale}`} strokeWidth={1.5 * scale} />
        </>
      ) : (
        <circle fill={colour} r={r} stroke={GROUND.whitewash} strokeWidth={1.5 * scale} />
      )}
      <g
        color={building ? colour : GROUND.whitewash}
        transform={`translate(${-7 * scale} ${-7 * scale}) scale(${(14 / 24) * scale})`}
      >
        <PlaceGlyph category={place.category} />
      </g>
    </g>
  )
}

/**
 * Places: each a pin with its glyph where it has room (src/maps/crowd.ts);
 * close in, the names beside the pins where the plan found room, and a
 * building's outline drawn under it. A pin without a name shows it on
 * hover. A pin is handed over from one drawing to the next as a name is
 * (leaflet/names.ts), so it fades as it comes and goes, and mid-zoom too.
 */
export function PlacesLayer({ projection, places, pins, labels, selected, interactive = false }: Props) {
  const fontSize = 12
  const outlined = projection.zoom >= OUTLINED_FROM ? places.filter((place) => place.outline && inBounds(projection.bounds, place.point)) : []
  if (!pins.length && !outlined.length) return null

  return (
    <g className="az-places">
      {outlined.map((place) => (
        // A pale casing under the line, so it stands out on any ground; the area in its chosen colour, else its category's.
        <g key={`outline-${place.id}`}>
          <path
            d={pathOf(projection, place.outline!, true)}
            fill="none"
            stroke={place.areaColour === 'white' ? GROUND.ink : GROUND.whitewash}
            strokeDasharray={place.underConstruction ? BUILDING_DASH : undefined}
            strokeLinejoin="round"
            strokeOpacity={0.7}
            strokeWidth={selected === place.id ? 4.5 : 3.5}
          />
          <path
            d={pathOf(projection, place.outline!, true)}
            fill={areaColourOf(place)}
            fillOpacity={place.underConstruction ? 0.1 : 0.24}
            stroke={areaColourOf(place)}
            // Under construction, the ground is marked out and not yet filled.
            strokeDasharray={place.underConstruction ? BUILDING_DASH : undefined}
            strokeLinejoin="round"
            strokeWidth={selected === place.id ? 2.25 : 1.5}
          />
        </g>
      ))}
      {/* The foremost last, so over the rest; the place open over them all. */}
      {[...pins].reverse().map((pin) => {
        const { place, x, y, scale, at, from, waiting } = pin
        const isSelected = selected === place.id
        const name = labels?.get(place.id) ?? null
        const off = Math.hypot(x - at[0], y - at[1])
        const rect = pinRect(pin)
        return (
          <g
            key={place.id}
            className={interactive && !waiting ? 'az-hit az-place' : 'az-place'}
            data-labelled={name ? '' : undefined}
            style={interactive && !waiting ? { cursor: 'pointer' } : undefined}
          >
            {!name && !waiting ? <title>{place.underConstruction ? `${place.name} (under construction)` : place.name}</title> : null}
            <g {...upright(at[0], at[1])} {...gated(projection, 'pin', place.id, rect, from, waiting)} {...(waiting ? null : kept(projection, rect))}>
              {/* One that stands off its spot, being one of several there, is tied to it. */}
              {off > 1 ? (
                <g>
                  <path d={`M${at[0]} ${at[1]}L${x} ${y}`} stroke={GROUND.whitewash} strokeWidth={3.5} />
                  <path d={`M${at[0]} ${at[1]}L${x} ${y}`} stroke={placeColour(place)} strokeWidth={1.5} />
                </g>
              ) : null}
              {projection.names ? (
                // On a live map its size steps with a short transition (maps.css), so a zoom's end isn't a jump.
                <g transform={`translate(${x} ${y})`}>
                  <g className="az-pin" style={{ transform: `scale(${scale})` }}>
                    <PlacePin place={place} selected={isSelected} x={0} y={0} />
                  </g>
                </g>
              ) : (
                <PlacePin place={place} scale={scale} selected={isSelected} x={x} y={y} />
              )}
            </g>
            {/* Keyed apart, so a name the plan places is mounted afresh and one it drops is let go of. */}
            {waiting ? null : (
              <text
                key={name ? 'named' : 'unnamed'}
                className="font-body az-place-label"
                dy={fontSize * 0.36}
                fill={GROUND.ink}
                fontSize={fontSize}
                fontWeight={600}
                opacity={name ? 1 : 0}
                textAnchor={name?.anchor ?? 'start'}
                x={name?.tx ?? x + PIN * scale + 6}
                y={name?.ty ?? y}
                {...upright(at[0], at[1])}
                {...(name ? named(projection, 'place', place.id, { box: name.box, live: name.live, from }) : null)}
                {...halo(GROUND.whitewash, 3)}
              >
                {place.name}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
