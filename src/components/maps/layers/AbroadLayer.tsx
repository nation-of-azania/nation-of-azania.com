import type { MouseEvent, PointerEvent, ReactNode } from 'react'

import {
  abroadCentre,
  abroadHomeBounds,
  freeTownFrom,
  namedFrom,
  nationFontSize,
  sameNation,
  worldSlug,
  type Abroad,
  type AbroadNation,
  type AbroadTown,
} from '@/maps/abroad'
import { type ClaimPart, type PartRole } from '@/maps/claims'
import { spoken } from '@/maps/data'
import type { Bounds, Outline, Point } from '@/maps/geo'
import { FREE_TOWN, GROUND, NO_NATION, pixelsPerBlock, STANCE_COLOURS } from '@/maps/palette'
import type { Stance } from '@/maps/registry'
import { isSiteKind, siteLine, type SiteFacts } from '@/maps/sites'
import { isServerKind, SERVER_INKS, SERVER_WORDS, type ServerKind } from '@/maps/trading'
import type { MapSelection } from '@/maps/url'

import type { Store } from '../hooks'
import {
  boundsTouch,
  halo,
  inBounds,
  kept,
  LabelPlacer,
  LIVE_CLOSE_IN,
  liveOf,
  livePlan,
  named,
  steadyHatch,
  textWidth,
  upright,
  type Live,
  type Projection,
  type Rect,
} from './projection'
import { SITE_R, SiteMark, siteMarkRect } from './SiteMark'
import { shownName, type Target } from './PressLayer'
import { outpostName, outpostOf } from './TownsLayer'
import { TRADING_R, TradingMark, tradingMarkRect, TradingPip } from './TradingMark'

/**
 * The rest of the world around Azania (src/maps/abroad.ts): every other
 * nation's towns and the towns of no nation, drawn quietly under the
 * nation's own layers — each in its nation's colour as the Rulercraft map
 * paints it (tempered, src/maps/palette.ts → nationInk), a thin edge and a
 * faint fill, the towns of no nation in no colour but in an edge by turns
 * dark and pale — so Azania, in its sea and saffron, stays the one in full
 * colour.
 *
 * Far out the world is nations: their names are set across their
 * heartlands in spaced capitals, a town too small to draw is a dot, and a
 * click opens the nation. A town of no nation has no such name to speak for
 * it, so the largest have their own marks and names out there, by the
 * ground they hold (src/maps/abroad.ts → freeTownFrom), and a click opens
 * the town at any zoom. Coming in, the capitals' names appear, then
 * every town's, smaller and quieter than Azania's and placed after them;
 * a click opens the town. A town's outposts and any claims detached from
 * it (src/maps/claims.ts) are edged as Azania's own are (./TownsLayer.tsx
 * → partEdge), an outpost striped and detached claims faint, in the
 * nation's colour either way; an outpost is marked at its spawn with a
 * hollow dot where a town has its dot, and named after every town, as its
 * town named it or by the town's name and "outpost". A server site
 * another nation holds wears the site's mark rimmed in its holder's
 * colour, with what it pays, since it changes hands by siege. The server's own places, which nobody holds
 * (src/maps/trading.ts), are drawn apart from every nation: a trading
 * outpost is a pip of the lagoon far out, then its own square mark, then
 * its name in italic, as an atlas sets what isn't a settlement; its claim
 * is edged in lagoon dots. A landmark is the same, quieter, in grey, and
 * only from closer in.
 *
 * Three hundred-odd towns and some thirty thousand claim corners, redrawn
 * each time the map settles, so the drawing is lean: the projection is
 * applied as the scale and shift it is rather than point by point, a
 * corner closer than a pixel to the last is dropped, a claim off the page
 * or smaller than a pixel is left out, and what a press opens is told by
 * arithmetic (./PressLayer.tsx), not by a handler a town.
 */

/**
 * How a nation is drawn: its edge and fill, the ink of its names, for the
 * towns of no nation the pale dashes over their dark edge (`pale`, which
 * they're washed in too), a hatch for a nation at war with Azania, and
 * how loudly its name is set — the diplomacy layer sets Azania's friends
 * and foes in bold, with a pennant in their stance's colour before the
 * name, and lets the neutral recede; `stance` is where Azania stands with
 * it, set only while the diplomacy is drawn.
 */
export type NationStyle = {
  line: string
  text: string
  fill: number
  pale?: { ink: string; dash: string; opacity: number }
  hatch?: boolean
  voice?: 'loud' | 'quiet'
  stance?: Stance | 'neutral'
}

/** Further out than this only nations are named, and a press on the land opens its nation; closer in the land is the ground, and a town opens by its mark or its name. */
export const NATIONS_BELOW = -4.5
/** Every town's home is marked from here in; a capital's from further out. */
const HOMES_FROM = -3.5
const CAPITALS_FROM = -5.5
/** Names: a capital's from here, every town's from closer; the nations' until here. */
const CAPITAL_NAMES_FROM = -4.25
const NAMES_FROM = -3
const NATION_NAMES_UNTIL = -3.25
/** A site's mark from here, its name from closer, and what it pays beneath from closer still. */
const SITES_FROM = -5.5
const SITE_NAMES_FROM = -3.5
const SUB_FROM = -2.5
const SUB_SIZE = 10
/**
 * The server's own places. Sixty-odd across the world, so far out a
 * trading outpost is a pip, which shows where the trade is without a word;
 * its mark from where a site's appears, its name with the sites'. A
 * landmark is quieter: nothing far out, its mark from closer in, its name
 * with the towns', and what it is beneath.
 */
const TRADING_MARKS_FROM = SITES_FROM
const LANDMARKS_FROM = -4.5
const NAME_FROM: Record<ServerKind, number> = { trading: SITE_NAMES_FROM, landmark: NAMES_FROM }
/** A town drawn smaller than this, in px, is a dot. */
const DOT_BELOW = 3
/** And one of no nation: its broken edge needs a length to be read along, and about a smaller claim is only specks. */
const FREE_DOT_BELOW = 16
/**
 * For the live map mid-gesture (leaflet/placing.ts): the nations' names,
 * and Azania's own, are kept in reserve while the drawn zoom is at or
 * beyond this, so a zoom out from where none is named brings them in; the
 * world's towns' names are kept in reserve this many to a copy of the
 * world, the best first, and a town is kept whose name would be set this
 * much further in.
 */
const NATION_RESERVES_UNTIL = -2.25
const TOWN_RESERVES = 40
const TOWN_RESERVE_REACH = 0.5

/** The projection as the scale and shift it is: Leaflet's is affine, so thirty thousand corners needn't each go through it. */
type Affine = { ax: number; bx: number; ay: number; by: number }

function affineOf(projection: Projection): Affine {
  const [x0, y0] = projection.project([0, 0])
  const [x1, y1] = projection.project([4096, 4096])
  return { ax: (x1 - x0) / 4096, bx: x0, ay: (y1 - y0) / 4096, by: y0 }
}

const at = (f: Affine, [x, z]: Point): [number, number] => [f.ax * x + f.bx, f.ay * z + f.by]

/** A claim's outline as a path, a corner within `min` px of the last one dropped; empty when it comes to less than a triangle. */
function ringPath(outline: Outline, f: Affine, min: number): string {
  let d = ''
  let n = 0
  let lx = 0
  let ly = 0
  for (let i = 0; i < outline.x.length; i++) {
    const x = f.ax * outline.x[i] + f.bx
    const y = f.ay * outline.z[i] + f.by
    if (n && Math.abs(x - lx) < min && Math.abs(y - ly) < min) continue
    d += `${n ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
    lx = x
    ly = y
    n++
  }
  return n >= 3 ? `${d}Z` : ''
}

/** A town's claims on the page, or only some of them (`only`, by index), each left out when it's off the page or under a pixel across. */
function claimsPath(town: AbroadTown, f: Affine, cull: Bounds, ppb: number, only?: number[]): string {
  let d = ''
  for (const i of only ?? town.claims.map((_, index) => index)) {
    const b = town.claimBounds[i]
    if (!b || !boundsTouch(b, cull)) continue
    if (Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * ppb < 1) continue
    d += ringPath(town.claims[i], f, 0.75)
  }
  return d
}

/**
 * A dot as a stroke of no length with a round cap, which draws a disc the
 * stroke's width across: one path holds a nation's hundreds, and on the
 * live map, whose lines keep their width mid-zoom (maps.css), each keeps
 * its size as a mark should.
 */
const dot = ([x, y]: [number, number]): string => `M${x.toFixed(1)} ${y.toFixed(1)}h0`

const onPage = (projection: Projection, town: AbroadTown) =>
  town.bounds !== null && boundsTouch(town.bounds, projection.bounds)

const sizePx = (b: Bounds, ppb: number) => Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * ppb

/** Whether a town's claims are too small here to outline, and it's drawn as a dot, or of no nation as a speck; an open one is outlined as long as it can be. */
const isDot = (town: AbroadTown, ppb: number, open: string | null): boolean =>
  sizePx(town.bounds!, ppb) < (town.nation || town.slug === open ? DOT_BELOW : FREE_DOT_BELOW)

/** A site's facts out of a town abroad; null for a players' town, and for the server's own places, which are no sites. */
export const abroadSite = (town: Pick<AbroadTown, 'kind' | 'income' | 'resource'>): SiteFacts | null =>
  isSiteKind(town.kind) ? { kind: town.kind, income: town.income, resource: town.resource, note: null } : null

/** How large one of the server's places is marked at a zoom; null where it isn't, or is a pip. */
const serverScale = (zoom: number, kind: ServerKind): number | null =>
  kind === 'trading'
    ? zoom >= TRADING_MARKS_FROM
      ? siteScale(zoom)
      : null
    : zoom >= LANDMARKS_FROM
      ? siteScale(zoom) * 0.85
      : null

/** The edge a town's claims are drawn in: its nation's, or for one of the server's places, its own. */
const edgeOf = (town: AbroadTown, styleOf: (nation: string | null) => NationStyle): string =>
  isServerKind(town.kind) ? SERVER_INKS[town.kind].edge : styleOf(town.nation).line

/** Whose a site is, in a word or two: its holder, or the server's own when nobody holds it. */
const holderWords = (town: Pick<AbroadTown, 'nation'>): string => (town.nation ? spoken(town.nation) : 'the server’s')

/** The nation an event fell on, by name: on its claims far out, or on a mark or a name of its own. */
const nationAt = (target: EventTarget | null): string | null =>
  (target as Element | null)?.closest?.('[data-nation]')?.getAttribute('data-nation') || null

/**
 * Lights the nation under the pointer: over its land far out, where a press
 * opens it, and over its name, its towns' marks and names. Mid-drag the map
 * slides under a still pointer: what passes beneath it isn't hovered, and
 * nothing restyles.
 */
const hoverOf = (hover: Store<string | null> | undefined) =>
  hover
    ? {
        onPointerOver: (event: PointerEvent) => {
          if (!event.buttons) hover.set(nationAt(event.target))
        },
        onPointerOut: (event: PointerEvent) => {
          if (!event.buttons && !nationAt(event.relatedTarget)) hover.set(null)
        },
      }
    : null

/** A town's claims on the page part by part (src/maps/claims.ts), each path saying which part it is; parts not drawn left out. */
type PartPath = { index: number; role: PartRole; d: string }

/** The dash an outpost's edge is drawn with, over its casing: shorter far out, where the lines are hairlines. */
const outpostDash = (zoom: number) => (zoom <= -3 ? '3 2' : '5 3')

/**
 * One part of a town's claims as drawn, edged as Azania's own parts are
 * (./TownsLayer.tsx → partEdge): the town itself a plain path; an
 * outpost's dashed over a casing of whitewash, so its edge reads striped,
 * whole still and in its nation's colour, and plainly not the town's own
 * (one striped dark and pale, whatever the part, is a town of no nation's);
 * detached claims quieter, the same colour, the line thinner
 * than the town's (never under a hairline) and fainter, on their own.
 * The colour and the width (`width`, with the group's stroke opacity,
 * `opacity`) come from the group above, so a nation hovered or open
 * restyles its outposts with the rest. Each path says which part it is,
 * so a click on an outpost can say it was one.
 */
function PartShape({ part, width, opacity, pale, zoom }: { part: PartPath; width: number; opacity: number; pale?: NationStyle['pale']; zoom: number }) {
  const { index, role, d } = part
  if (pale) {
    // Its detached claims are quieter as any town's are; its outposts need nothing more, being striped as it is.
    const quiet = role === 'detached' ? 0.65 : 1
    return (
      <g data-role={role} strokeOpacity={opacity * quiet}>
        <path d={d} strokeWidth={width * quiet + 1.25} />
        <path d={d} fill="none" stroke={pale.ink} strokeDasharray={pale.dash} strokeWidth={width * quiet} />
      </g>
    )
  }
  if (role === 'outpost')
    return (
      <g data-part={index} data-role={role}>
        <path d={d} fill="none" stroke={GROUND.whitewash} strokeDasharray="none" strokeOpacity={0.9} />
        <path d={d} strokeDasharray={outpostDash(zoom)} />
      </g>
    )
  if (role === 'detached')
    return <path d={d} data-part={index} data-role={role} strokeOpacity={opacity * 0.65} strokeWidth={Math.max(1, width * 0.75)} />
  return <path d={d} data-part={index} data-role={role} />
}

function partPaths(town: AbroadTown, f: Affine, cull: Bounds, ppb: number): PartPath[] {
  if (!town.parts.length) {
    const d = claimsPath(town, f, cull, ppb)
    return d ? [{ index: 0, role: 'main', d }] : []
  }
  return town.parts.flatMap((part, index) => {
    const d = claimsPath(town, f, cull, ppb, part.claims)
    return d ? [{ index, role: part.role, d }] : []
  })
}

/**
 * The claims abroad, a group per nation (its colour set once on the group)
 * and a path per part of each town (PartShape), with the towns too small
 * to draw as dots, a path per nation for all of them. Far out, where a
 * click opens the nation anyway, all a nation's claims are one path, its
 * outposts among them: at the scale of the world the nation is the unit,
 * and an atlas colours a country's exclaves as the country, with nothing
 * more said until the reader comes in. The server's own places are
 * a group of their own, in no nation's colour: a claim each, edged in dots
 * of their ink over the faintest wash, since nobody holds them, and only
 * from where their marks appear; further out, or too small to draw, a
 * place is left to its mark. The selected nation's are drawn stronger, the
 * selected town's stronger still, on top.
 */
export function AbroadClaims({
  projection,
  abroad,
  styleOf,
  selected,
  onSelect,
  hover,
  landOpens = false,
}: {
  projection: Projection
  abroad: Abroad
  styleOf: (nation: string | null) => NationStyle
  selected: { town: string | null; nation: string | null }
  /** Whether the land opens its nation: far out, and in the war view. Otherwise it's the ground, and a town opens by its mark or its name. */
  landOpens?: boolean
  /** A nation pressed, on its land. */
  onSelect?: (selection: MapSelection) => void
  /** The nation under the pointer, by name, for whatever shows it. */
  hover?: Store<string | null>
}) {
  const { ppb, zoom } = projection
  const f = affineOf(projection)
  const cull = projection.bounds
  const merged = zoom < NATIONS_BELOW
  const groups = new Map<string, { paths: { town: AbroadTown; parts: PartPath[] }[]; all: string; dots: string }>()
  let specks = ''
  const server: { town: AbroadTown; kind: ServerKind; d: string }[] = []
  let picked: { town: AbroadTown; parts: PartPath[] } | null = null
  for (const town of abroad.towns) {
    if (!onPage(projection, town)) continue
    if (isServerKind(town.kind)) {
      const drawn = serverScale(zoom, town.kind) !== null && sizePx(town.bounds!, ppb) >= DOT_BELOW
      const d = drawn ? claimsPath(town, f, cull, ppb) : ''
      if (!d) continue
      server.push({ town, kind: town.kind, d })
      if (town.slug === selected.town) picked = { town, parts: [{ index: 0, role: 'main', d }] }
      continue
    }
    const key = town.nation ?? ''
    const group = groups.get(key) ?? { paths: [], all: '', dots: '' }
    groups.set(key, group)
    if (isDot(town, ppb, selected.town)) {
      const centre = abroadCentre(town)
      if (centre && key) group.dots += dot(at(f, centre))
      // One of no nation is a speck of its own, there being no nation to open, or its mark alone where it has one.
      else if (centre && !homeMark(zoom, town)) specks += dot(at(f, centre))
      continue
    }
    // A nation's towns are one shape far out; a town of no nation is always itself, there being no nation to open.
    if (merged && key) {
      group.all += claimsPath(town, f, cull, ppb)
      continue
    }
    const parts = partPaths(town, f, cull, ppb)
    if (!parts.length) continue
    group.paths.push({ town, parts })
    if (town.slug === selected.town) picked = { town, parts }
  }
  const width = zoom >= -2 ? 1.25 : 1
  const pickedNation = selected.nation ? abroad.nationBySlug.get(selected.nation)?.name : null

  const click = (event: MouseEvent) => {
    const name = nationAt(event.target)
    const nation = name ? abroad.nationByName.get(name) : null
    if (nation) onSelect?.({ kind: 'nation', slug: nation.slug })
  }
  const pressable = landOpens && onSelect !== undefined

  // A nation at war with Azania is hatched in its stance's red, in the page's own pixels, so it reads the same at every zoom.
  const hatch = `${projection.id}-war-hatch`
  const anyHatch = [...groups.keys()].some((key) => styleOf(key || null).hatch)

  return (
    <g
      className={landOpens ? 'az-abroad az-hit' : 'az-abroad'}
      onClick={pressable ? click : undefined}
      style={pressable ? { cursor: 'pointer' } : undefined}
      {...(landOpens ? hoverOf(hover) : null)}
    >
      {anyHatch ? (
        <defs>
          <pattern
            height={7}
            id={hatch}
            patternTransform="rotate(-45)"
            patternUnits="userSpaceOnUse"
            width={7}
            {...steadyHatch(-45)}
          >
            <rect fill={STANCE_COLOURS.war.line} fillOpacity={0.12} height={7} width={7} />
            <line stroke={STANCE_COLOURS.war.line} strokeOpacity={0.6} strokeWidth={1.5} x1={0} x2={0} y1={0} y2={7} />
          </pattern>
        </defs>
      ) : null}
      {[...groups].map(([key, group]) => {
        const style = styleOf(key || null)
        const strong = Boolean(key) && key === pickedNation
        return (
          <g
            data-hatch={style.hatch ? '' : undefined}
            data-nation={key}
            fill={style.hatch ? `url(#${hatch})` : (style.pale?.ink ?? style.line)}
            fillOpacity={style.hatch ? 1 : strong ? Math.max(0.16, style.fill * 2) : style.fill}
            key={key}
            stroke={style.line}
            strokeLinejoin="round"
            strokeOpacity={style.pale?.opacity ?? (strong ? 1 : 0.75)}
            strokeWidth={strong ? width + 0.75 : width}
          >
            {group.all ? <path d={group.all} /> : null}
            {group.paths.map(({ town, parts }) => (
              <g key={town.slug}>
                {parts.map((part) => (
                  <PartShape key={part.index} opacity={style.pale?.opacity ?? (strong ? 1 : 0.75)} pale={style.pale} part={part} width={strong ? width + 0.75 : width} zoom={zoom} />
                ))}
              </g>
            ))}
            {/* Too small for its edge, one of no nation is a pale speck in a dark rim. */}
            {specks && !key ? (
              <g fill="none" strokeLinecap="round">
                <path d={specks} strokeWidth={zoom < -6 ? 3.6 : 4.6} />
                <path d={specks} stroke={style.pale?.ink} strokeWidth={zoom < -6 ? 1.8 : 2.4} />
              </g>
            ) : null}
            {group.dots ? (
              <path
                d={group.dots}
                fill="none"
                stroke={style.hatch ? `url(#${hatch})` : style.line}
                strokeLinecap="round"
                strokeOpacity={0.9}
                strokeWidth={zoom < -6 ? 2.6 : 3.2}
              />
            ) : null}
          </g>
        )
      })}
      {/* The server's own places: nobody's, so in no nation's group, never merged; opened by their marks and names. */}
      {server.length ? (
        <g strokeLinecap="round" strokeLinejoin="round">
          {server.map(({ town, kind, d }) => (
            <path
              d={d}
              fill={SERVER_INKS[kind].edge}
              fillOpacity={0.06}
              key={town.slug}
              stroke={SERVER_INKS[kind].edge}
              strokeDasharray="0.5 3.5"
              strokeOpacity={0.95}
              strokeWidth={width + 0.75}
            />
          ))}
        </g>
      ) : null}
      {/* The open town, lifted off the page: its edge in its colour over a whitewash casing, whatever that colour is; one of the server's places washed lighter, being nobody's. */}
      {picked ? (
        <g data-nation={picked.town.nation ?? ''} strokeLinejoin="round">
          <path
            d={picked.parts.map(({ d }) => d).join('')}
            fill="none"
            stroke={GROUND.whitewash}
            strokeOpacity={0.9}
            strokeWidth={width + 3.5}
          />
          <g
            fill={(picked.town.nation || isServerKind(picked.town.kind) ? null : styleOf(null).pale?.ink) ?? edgeOf(picked.town, styleOf)}
            fillOpacity={isServerKind(picked.town.kind) ? 0.1 : 0.22}
            stroke={edgeOf(picked.town, styleOf)}
            strokeWidth={width + 1}
          >
            {picked.parts.map((part) => (
              <PartShape key={part.index} opacity={1} pale={picked.town.nation || isServerKind(picked.town.kind) ? undefined : styleOf(null).pale} part={part} width={width + 1} zoom={zoom} />
            ))}
          </g>
        </g>
      ) : null}
    </g>
  )
}

/** A town's name abroad, where the plan found room: as it's set, and for one of the server's places, which. */
export type AbroadName = Rect & { fontSize: number; tracking: number; text: string; sub: string | null; server: ServerKind | null; live?: Live }

/**
 * A nation's name across its heartland, where the plan found room; `mark`,
 * the colour of the pennant set before it while the diplomacy is on and
 * Azania holds a stance toward it; `live`, how it may move mid-gesture on
 * the live map's own canvas.
 */
export type NationName = Rect & { fontSize: number; tracking: number; text: string; opacity: number; mark?: string; live?: Live }

/** The pennant before a nation's name (NationName.mark), by the name's size: its width and height, and the gap to the name. */
const pennantOf = (fontSize: number) => ({ width: fontSize * 0.95, height: fontSize * 0.68, gap: fontSize * 0.32 })

/** The world's names: its towns' by address, its towns' outposts' by address and part (`${slug}/${part}`), and far out the nations'. */
export type AbroadPlan = { towns: Map<string, AbroadName>; outposts: Map<string, AbroadName>; nations: Map<string, NationName> }

export const EMPTY_ABROAD_PLAN: AbroadPlan = { towns: new Map(), outposts: new Map(), nations: new Map() }

/** Azania itself among the nations far out: its name, and where to set it. */
export type HomeNation = {
  name: string
  heart: Point
  extent: Bounds | null
  chunks: number
  /** Whether it's the viewer's home, and so set apart: larger, first of all the names, underscored. On anybody else's map it's a nation like the rest. */
  led: boolean
}

/** A small town of no nation is marked and named where any town is. */
const FREE_NEAR = { mark: HOMES_FROM, name: NAMES_FROM }

/** The mark at a town's home: a dot, a capital's ringed, a touch larger and in two halves for one of no nation, which has it as soon as it's outlined, the land opening nothing; null when it isn't shown at this zoom. */
const homeMark = (zoom: number, town: AbroadTown): { r: number; ring: number } | null => {
  if (town.kind !== 'town' || !town.home) return null
  if (town.capital) return zoom >= CAPITALS_FROM ? { r: zoom >= -2 ? 3 : 2.5, ring: zoom >= -2 ? 5.5 : 4.5 } : null
  if (!town.nation) return zoom >= freeTownFrom(town.chunks, FREE_NEAR).mark || (town.bounds && !isDot(town, pixelsPerBlock(zoom), null)) ? { r: zoom >= -2 ? 3.75 : zoom >= -4.5 ? 3.25 : 2.75, ring: 0 } : null
  return zoom >= HOMES_FROM ? { r: zoom >= -2 ? 2.75 : 2.25, ring: 0 } : null
}

/** The mark at an outpost's spawn, its radius: a hollow dot, a touch bigger than a town's dot since it's only an edge, and well under a capital's ring; null further out than the homes are marked. */
const outpostRing = (zoom: number): number | null => (zoom >= HOMES_FROM ? (zoom >= -2 ? 3 : 2.5) : null)

/** A town's outposts on the page, each with its index among the town's parts (its key in the plan). */
const outpostsOn = (projection: Projection, town: AbroadTown): { part: ClaimPart; index: number }[] =>
  isServerKind(town.kind)
    ? []
    : town.parts.flatMap((part, index) =>
        part.role === 'outpost' && inBounds(projection.bounds, part.centre) ? [{ part, index }] : [],
      )

const siteScale = (zoom: number) => (zoom <= -4.5 ? 0.55 : zoom <= -3 ? 0.7 : 0.85)

/** The spots a name may take about the point (x, y), best first: above it, below, to its right, to its left, `clear` of the mark there. */
const spotsAbout = (x: number, y: number, width: number, height: number, clear: number, box: (cx: number, top: number) => AbroadName): AbroadName[] => [
  box(x, y - clear - height),
  box(x, y + clear),
  box(x + clear + width / 2, y - height / 2),
  box(x - clear - width / 2, y - height / 2),
]

/**
 * A nation's name: sized by how much ground it holds, spaced out across its
 * heartland where there's room, as an atlas sets a country's name, and
 * kept on the page when its heartland runs off an edge.
 */
function nationName(
  projection: Projection,
  name: string,
  heart: Point,
  extent: Bounds | null,
  chunks: number,
  home: boolean,
  mark: string | null = null,
): NationName[] {
  const { zoom, ppb } = projection
  const text = spoken(name).toUpperCase()
  const fontSize = nationFontSize(chunks, zoom, home)
  const across = extent ? (extent.maxX - extent.minX) * ppb : 0
  const bare = textWidth(text, fontSize)
  // Never tighter than a little air, nor looser than a letter's width apart.
  const tracking = Math.max(fontSize * (home ? 0.3 : 0.12), Math.min(fontSize * 0.7, (across * 0.75 - bare) / Math.max(1, text.length - 1)))
  // The pennant, where there is one, takes its room before the name.
  const flag = mark ? pennantOf(fontSize).width + pennantOf(fontSize).gap : 0
  const width = bare + tracking * text.length + 6 + flag
  const height = fontSize + 6
  const [hx, y] = projection.project(heart)
  const view = projection.view ?? projection.bounds
  const [left] = projection.project([view.minX, view.minZ])
  const [right] = projection.project([view.maxX, view.maxZ])
  // A heart near the page's edge keeps its name on the page; one further off leaves it where it falls.
  const near = inBounds(projection.bounds, heart) && right - left > width + 24
  const x = near ? Math.min(right - 12 - width / 2, Math.max(left + 12 + width / 2, hx)) : hx
  const opacity = home ? 1 : zoom <= NATIONS_BELOW ? 0.85 : 0.7
  const box = (cy: number): NationName => ({ x: x - width / 2, y: cy - height / 2, width, height, fontSize, tracking, text, opacity, mark: mark ?? undefined })
  return [box(y), box(y - height * 1.1), box(y + height * 1.1)]
}

/** The zoom from which a nation holding so much ground is named: the live zooms its name may show in run from here up to NATION_NAMES_UNTIL. */
const nationTier = (chunks: number): number => (chunks >= 6000 ? -99 : chunks >= 2500 ? -6.5 : chunks >= 600 ? -5.5 : -4.5)

/**
 * Azania's own name among the nations far out: placed before its towns'
 * names at the scale of the world, after them nearer; on the live map's
 * own canvas, kept in reserve when it lost, or nearer in than it's named,
 * for a zoom out to bring in.
 */
export function placeHomeName(projection: Projection, home: HomeNation, placer: LabelPlacer, reserve = false): NationName | null {
  const { zoom } = projection
  // On a map that isn't an Azanian's, it's named from as near in as any nation of its size.
  const from = home.led ? -99 : nationTier(home.chunks)
  const placeable = zoom <= NATION_NAMES_UNTIL && (home.led || home.chunks >= namedFrom(zoom))
  const reservable = reserve && zoom <= NATION_RESERVES_UNTIL && (home.led || home.chunks >= namedFrom(zoom + 1))
  if (!placeable && !reservable) return null
  const candidates = nationName(projection, home.name, home.heart, home.extent, home.chunks, home.led)
  const rank = placer.rank()
  const spot = placeable ? placer.tryPlace(candidates) : null
  if (!livePlan(projection)) return spot
  // It leads every name of Azania's at the scale of the world (class 0 up to HOME_NAME_FIRST), and is kept on the page about its heart.
  const live = (at: number, held: boolean) =>
    liveOf(candidates, at, rank, [from, NATION_NAMES_UNTIL], home.led ? 1 : 2, { lead: home.led ? HOME_NAME_FIRST : undefined, clamp: projection.project(home.heart), reserve: held || undefined })
  if (spot) return { ...spot, live: live(candidates.indexOf(spot), false) }
  return reservable ? { ...candidates[0], live: live(0, true) } : null
}

/** From here out, Azania's name outranks its own towns' names, which crowd at the scale of the world. */
export const HOME_NAME_FIRST = -5.5

/**
 * The zoom from which a town abroad is named: a capital's from further out
 * than a town's, a large one of no nation from further still, a site's and
 * the server's places' as their marks ask. With the diplomacy drawn
 * (`stances`) the far names are the nations' alone.
 */
const nameFrom = (town: AbroadTown, stances: boolean): number =>
  isServerKind(town.kind)
    ? NAME_FROM[town.kind]
    : town.kind !== 'town'
      ? SITE_NAMES_FROM
      : town.capital
        ? CAPITAL_NAMES_FROM
        : town.nation || stances
          ? NAMES_FROM
          : freeTownFrom(town.chunks, FREE_NEAR).name

/**
 * Finds the world's names a spot, after Azania's own have had theirs; part
 * of the label plan (./labels.ts). The sites' marks and the server's places'
 * take their room first, then the nations' names far out, the greatest
 * first, then the capitals', then every town's, biggest first; the sites'
 * and the server's places', having nobody living there, come last, and
 * after every town its outposts, at their spawns. Azania's Towny nation
 * (`home`) is never named among them: its own name says it.
 * On the live map's own canvas each name says how it may move mid-gesture,
 * and what lost is kept in reserve (`reserve`), hidden: every nation on the
 * page that a zoom in of a level would name, while the drawn zoom isn't
 * too near, and the names close in, a few dozen of the world's towns.
 */
export function placeAbroadNames(
  projection: Projection,
  abroad: Abroad,
  home: string | null,
  placer: LabelPlacer,
  reserve = false,
  /** Each nation's style while the diplomacy is on: a nation Azania holds a stance toward is named with a pennant in its colour. */
  styleOf?: (nation: string | null) => NationStyle,
): AbroadPlan {
  const { zoom } = projection
  const live = livePlan(projection)
  const towns = new Map<string, AbroadName>()
  const outposts = new Map<string, AbroadName>()
  const nations = new Map<string, NationName>()
  const visible = abroad.towns.filter((town) => onPage(projection, town))

  if (zoom >= SITES_FROM) {
    for (const town of visible) {
      if (town.kind === 'town' || !town.home) continue
      const [x, y] = projection.project(town.home)
      if (!isServerKind(town.kind)) placer.claim(siteMarkRect(x, y, siteScale(zoom)))
      else {
        // A pip far out claims nothing: the nations' names may cross it, as they do a dot.
        const scale = serverScale(zoom, town.kind)
        if (scale) placer.claim(tradingMarkRect(x, y, scale))
      }
    }
  }
  const nationsPlaceable = zoom <= NATION_NAMES_UNTIL
  const nationsReservable = reserve && zoom <= NATION_RESERVES_UNTIL
  if (nationsPlaceable || nationsReservable) {
    const least = namedFrom(zoom)
    const nearer = namedFrom(zoom + 1)
    const great = [...abroad.nations].sort((a, b) => b.chunks - a.chunks)
    for (const nation of great) {
      if (!nation.heart || !nation.extent || !boundsTouch(nation.extent, projection.bounds)) continue
      // Towns of Azania's Towny nation that the map doesn't hold as its own stay abroad, under Azania's name: never named twice.
      if (sameNation(nation.name, home)) continue
      const placeable = nationsPlaceable && nation.chunks >= least
      const reservable = nationsReservable && nation.chunks >= nearer
      if (!placeable && !reservable) continue
      const style = styleOf?.(nation.name)
      const mark = style?.stance && style.stance !== 'neutral' ? style.line : null
      const candidates = nationName(projection, nation.name, nation.heart, nation.extent, nation.chunks, false, mark)
      const rank = placer.rank()
      const spot = placeable ? placer.tryPlace(candidates) : null
      if (!live) {
        if (spot) nations.set(nation.slug, spot)
        continue
      }
      const facts = (at: number, held: boolean) =>
        liveOf(candidates, at, rank, [nationTier(nation.chunks), NATION_NAMES_UNTIL], 2, { clamp: projection.project(nation.heart!), reserve: held || undefined })
      if (spot) nations.set(nation.slug, { ...spot, live: facts(candidates.indexOf(spot), false) })
      else if (reservable) nations.set(nation.slug, { ...candidates[0], live: facts(0, true) })
    }
  }

  const townsReservable = reserve && LIVE_CLOSE_IN
  const stances = Boolean(styleOf)
  // The few named from far out among the nations are kept in reserve as the nations are, a level ahead, so a zoom brings them in.
  const farReservable = (town: AbroadTown) => reserve && !town.nation && nameFrom(town, stances) < NAMES_FROM && zoom + 1 >= nameFrom(town, stances)
  const order = visible
    .filter((town) => town.home && (zoom + (townsReservable ? TOWN_RESERVE_REACH : 0) >= nameFrom(town, stances) || farReservable(town)))
    .sort((a, b) => Number(b.capital) - Number(a.capital) || b.residents - a.residents || b.chunks - a.chunks)
  let reserves = 0
  for (const town of order) {
    const site = abroadSite(town)
    const server = isServerKind(town.kind) ? town.kind : null
    // A town's name in spaced capitals; one of the server's places' as it's spelt, in italic, as an atlas sets what isn't a settlement.
    const fontSize = server ? 11 : town.capital ? 11 : 10
    const tracking = server ? 0.2 : fontSize * 0.12
    const text = server ? spoken(town.name) : spoken(town.name).toUpperCase()
    const sub =
      zoom < SUB_FROM
        ? null
        : site
          ? `${holderWords(town)} · ${siteLine(site)}`
          : server === 'landmark'
            ? `the server’s ${SERVER_WORDS.landmark.label.toLowerCase()}`
            : null
    const subHeight = sub ? 12 : 0
    const width = Math.max(textWidth(text, fontSize, tracking), sub ? textWidth(sub, SUB_SIZE) : 0) + 6
    const height = fontSize + 6 + subHeight
    const [x, y] = projection.project(town.home!)
    const clear = site
      ? SITE_R * siteScale(zoom) + 5
      : server
        ? TRADING_R * (serverScale(zoom, server) ?? siteScale(zoom)) + 5
        : (homeMark(zoom, town)?.ring || 3) + 4
    const box = (cx: number, top: number): AbroadName => ({ x: cx - width / 2, y: top, width, height, fontSize, tracking, text, sub, server })
    const candidates = spotsAbout(x, y, width, height, clear, box)
    const rank = placer.rank()
    const from = nameFrom(town, stances)
    const spot = zoom >= from ? placer.tryPlace(candidates) : null
    if (!live) {
      if (spot) towns.set(town.slug, spot)
      continue
    }
    if (spot) towns.set(town.slug, { ...spot, live: liveOf(candidates, candidates.indexOf(spot), rank, [from, 99], 2) })
    else if (farReservable(town) || (townsReservable && reserves < TOWN_RESERVES)) {
      reserves++
      towns.set(town.slug, { ...candidates[0], live: liveOf(candidates, 0, rank, [from, 99], 2, { reserve: true }) })
    }
  }

  // The towns' outposts, after every town, from where every town is named: each as its town called it, with whose it
  // is beneath from close-ish in, else by the town's name and "outpost"; a size under a town's, about its hollow dot.
  const ring = outpostRing(zoom)
  if (zoom >= NAMES_FROM && ring !== null)
    for (const town of order)
      for (const { part, index } of outpostsOn(projection, town)) {
        const given = part.spawns[0]?.name ?? null
        const text = outpostName(town.name, given).toUpperCase()
        const sub = given && zoom >= SUB_FROM ? outpostOf(town.name) : null
        const fontSize = 9.5
        const tracking = fontSize * 0.12
        const height = fontSize + 6 + (sub ? 12 : 0)
        const width = Math.max(textWidth(text, fontSize, tracking), sub ? textWidth(sub, SUB_SIZE) : 0) + 6
        const [x, y] = projection.project(part.centre)
        const box = (cx: number, top: number): AbroadName => ({ x: cx - width / 2, y: top, width, height, fontSize, tracking, text, sub, server: null })
        const candidates = spotsAbout(x, y, width, height, ring + 4, box)
        const rank = placer.rank()
        const spot = placer.tryPlace(candidates)
        if (spot) outposts.set(`${town.slug}/${index}`, live ? { ...spot, live: liveOf(candidates, candidates.indexOf(spot), rank, [NAMES_FROM, 99], 2) } : spot)
      }
  return { towns, outposts, nations }
}

/**
 * The world's marks and names, over the nation's own layers and under
 * nothing but the sieges: each town's home as a dot in its nation's colour
 * (a capital's ringed, as an atlas marks one), each outpost's spawn as a
 * hollow dot in the same, the sites' marks rimmed in their holders'
 * colours, the server's places' squares where its markers stand, the
 * towns' names in a dark shade of their nation's, their outposts' a size
 * smaller, the server's places' in their own ink, and far out the nations'
 * names, Azania's in the deep sea. A click on an outpost's mark or name
 * opens its town and looks at the outpost.
 */
export function AbroadMarks({
  projection,
  abroad,
  styleOf,
  labels,
  home = null,
  mine = null,
  selected,
  interactive = false,
  hover,
}: {
  projection: Projection
  abroad: Abroad
  styleOf: (nation: string | null) => NationStyle
  labels: AbroadPlan
  /** Azania as it's named among them. */
  home?: HomeNation | null
  /** The viewer's own nation's address, when it's one of these: its name underscored, as Azania's is on an Azanian's map. */
  mine?: string | null
  selected: { town: string | null; nation: string | null }
  /** Whether the marks and names answer to a press (./PressLayer.tsx, by abroadTargets). */
  interactive?: boolean
  /** The nation under the pointer, by name, for whatever shows it. */
  hover?: Store<string | null>
}) {
  const { zoom } = projection
  const scale = siteScale(zoom)
  const hit = interactive ? 'az-hit' : undefined
  const cursor = interactive ? { cursor: 'pointer' } : undefined
  const visible = abroad.towns.filter((town) => town.home && onPage(projection, town))
  const ring = outpostRing(zoom)
  return (
    <g className="az-abroad-marks" {...hoverOf(hover)}>
      {visible.map((town) => {
        const site = abroadSite(town)
        const server = isServerKind(town.kind) ? town.kind : null
        const serverAt = server ? serverScale(zoom, server) : null
        const pip = server === 'trading' && !serverAt
        const mark = homeMark(zoom, town)
        const label = labels.towns.get(town.slug)
        if (!label && !mark && !serverAt && !pip && !(site && zoom >= SITES_FROM)) return null
        const style = styleOf(town.nation)
        const ink = server ? SERVER_INKS[server].text : style.text
        const [hx, hy] = projection.project(town.home!)
        const isSelected = selected.town === town.slug
        const title = server ? `${spoken(town.name)} · ${SERVER_WORDS[server].label}` : null
        // The marks the plan keeps the names off (placeAbroadNames), said on their holders for the live map mid-gesture.
        const keep = server && serverAt ? tradingMarkRect(hx, hy, serverAt) : site && zoom >= SITES_FROM ? siteMarkRect(hx, hy, scale) : null
        return (
          <g
            className={hit}
            data-nation={town.nation ?? undefined}
            key={town.slug}
            style={cursor}
          >
            <g {...upright(hx, hy)} {...(keep ? kept(projection, keep) : null)}>
              {server && serverAt ? (
                <TradingMark kind={server} scale={serverAt} selected={isSelected} x={hx} y={hy}>
                  <title>{title}</title>
                </TradingMark>
              ) : pip ? (
                <TradingPip x={hx} y={hy}>
                  <title>{title}</title>
                </TradingPip>
              ) : site && zoom >= SITES_FROM ? (
                <SiteMark facts={site} ring={town.nation ? style.line : NO_NATION.line} scale={scale} selected={isSelected} x={hx} y={hy}>
                  <title>{`${spoken(town.name)} · ${holderWords(town)}`}</title>
                </SiteMark>
              ) : mark && style.pale ? (
                <FreeMark ink={style.line} open={isSelected} opacity={style.pale.opacity} r={mark.r} x={hx} y={hy}>
                  <title>{`${spoken(town.name)} · no nation`}</title>
                </FreeMark>
              ) : mark ? (
                <>
                  {mark.ring ? <circle cx={hx} cy={hy} fill={GROUND.whitewash} r={mark.ring} stroke={style.line} strokeWidth={1.25} /> : null}
                  <circle
                    cx={hx}
                    cy={hy}
                    fill={isSelected ? GROUND.ink : style.line}
                    r={mark.r}
                    stroke={mark.ring ? 'none' : GROUND.whitewash}
                    strokeWidth={1}
                  >
                    <title>{spoken(town.name)}</title>
                  </circle>
                </>
              ) : null}
            </g>
            {label ? (
              <g {...upright(hx, hy)} {...named(projection, 'abroad', town.slug, { box: label, live: label.live })}>
                <text
                  className={label.server ? 'font-display' : 'font-label'}
                  fill={ink}
                  fontSize={label.fontSize}
                  fontStyle={label.server ? 'italic' : undefined}
                  fontWeight={town.capital || isSelected ? 700 : 600}
                  letterSpacing={label.tracking}
                  opacity={isSelected || label.server === 'trading' ? 1 : 0.88}
                  textAnchor="middle"
                  x={label.x + label.width / 2 + label.tracking / 2}
                  y={label.y + label.fontSize + 2}
                  {...halo(GROUND.whitewash, 3)}
                >
                  {label.text}
                </text>
                {label.sub ? (
                  <text
                    className="font-body"
                    fill={ink}
                    fontSize={SUB_SIZE}
                    fontWeight={600}
                    opacity={0.85}
                    textAnchor="middle"
                    x={label.x + label.width / 2}
                    y={label.y + label.fontSize + 2 + 12}
                    {...halo(GROUND.whitewash, 3)}
                  >
                    {label.sub}
                  </text>
                ) : null}
              </g>
            ) : null}
          </g>
        )
      })}
      {ring !== null
        ? visible.map((town) =>
            outpostsOn(projection, town).map(({ part, index }) => {
              const key = `${town.slug}/${index}`
              const label = labels.outposts.get(key)
              const style = styleOf(town.nation)
              const [x, y] = projection.project(part.centre)
              const isSelected = selected.town === town.slug
              return (
                <g className={hit} data-nation={town.nation ?? undefined} key={key} style={cursor}>
                  <g {...upright(x, y)}>
                    <circle cx={x} cy={y} fill={GROUND.whitewash} r={ring} stroke={isSelected ? GROUND.ink : style.line} strokeWidth={1.25}>
                      <title>{outpostName(town.name, part.spawns[0]?.name ?? null)}</title>
                    </circle>
                  </g>
                  {label ? (
                    <g {...upright(x, y)} {...named(projection, 'outpost', key, { box: label, live: label.live })}>
                      <text
                        className="font-label"
                        fill={style.text}
                        fontSize={label.fontSize}
                        fontWeight={600}
                        letterSpacing={label.tracking}
                        opacity={isSelected ? 0.95 : 0.8}
                        textAnchor="middle"
                        x={label.x + label.width / 2 + label.tracking / 2}
                        y={label.y + label.fontSize + 2}
                        {...halo(GROUND.whitewash, 3)}
                      >
                        {label.text}
                      </text>
                      {label.sub ? (
                        <text
                          className="font-body"
                          fill={style.text}
                          fontSize={SUB_SIZE}
                          fontWeight={600}
                          opacity={0.8}
                          textAnchor="middle"
                          x={label.x + label.width / 2}
                          y={label.y + label.fontSize + 2 + 12}
                          {...halo(GROUND.whitewash, 3)}
                        >
                          {label.sub}
                        </text>
                      ) : null}
                    </g>
                  ) : null}
                </g>
              )
            }),
          )
        : null}
      {[...labels.nations].map(([slug, label]) => {
        const nation: AbroadNation | undefined = slug ? abroad.nationBySlug.get(slug) : undefined
        const azania = !slug
        // Azania set apart, on an Azanian's map; on any other it's one of the nations, in the ink of its own claims.
        const led = azania && Boolean(home?.led)
        const style = azania ? null : styleOf(nation?.name ?? null)
        const page = azania ? (home ? worldSlug(home.name) : null) : (nation?.slug ?? null)
        const underscore = led ? GROUND.saffron : slug && slug === mine ? style?.line : null
        const ink = style?.text ?? GROUND.sea800
        const loud = style?.voice === 'loud'
        // With the diplomacy on, the neutral nations' names step well back, so the friends' and foes' stand out.
        const quiet = style?.voice === 'quiet' ? 0.55 : 1
        const pennant = label.mark ? pennantOf(label.fontSize) : null
        const flag = pennant ? pennant.width + pennant.gap : 0
        // Set across the heartland, it keeps its size about its own middle mid-zoom.
        return (
          <g
            data-nation={nation?.name}
            key={slug || 'home'}
            {...upright(label.x + label.width / 2, label.y + label.height / 2)}
            {...named(projection, 'nation', slug || 'home', { box: label, live: label.live })}
          >
            {/* The pennant of a nation Azania holds a stance toward, in its stance's colour, before the name. */}
            {pennant && label.mark ? (
              <path
                className={hit}
                d={pennantPath(label.x + 3, label.y + (label.height - pennant.height) / 2, pennant.width, pennant.height)}
                fill={label.mark}
                stroke={GROUND.whitewash}
                strokeLinejoin="round"
                strokeWidth={1.25}
                style={cursor}
              />
            ) : null}
            <text
              className={cnHit(hit, 'font-display')}
              fill={ink}
              fontSize={label.fontSize}
              fontWeight={led || selected.nation === page || loud ? 700 : 500}
              letterSpacing={label.tracking}
              opacity={
                led || loud
                  ? 1
                  : label.opacity * (selected.nation && selected.nation !== page ? 0.7 : 1) * quiet
              }
              style={cursor}
              textAnchor="middle"
              x={label.x + flag + (label.width - flag) / 2 + label.tracking / 2}
              y={label.y + label.fontSize}
              {...halo(GROUND.whitewash, led ? 3.5 : 2.5)}
            >
              {label.text}
            </text>
            {/* The viewer's own, underscored: Azania's in saffron, another's in its colour. */}
            {underscore ? (
              <path
                d={`M${(label.x + label.width * 0.3).toFixed(1)} ${(label.y + label.fontSize + 5).toFixed(1)}h${(label.width * 0.4).toFixed(1)}`}
                stroke={underscore}
                strokeLinecap="round"
                strokeWidth={2.5}
              />
            ) : null}
          </g>
        )
      })}
    </g>
  )
}

/**
 * What a press on the world opens, where AbroadClaims and AbroadMarks draw
 * it: a town by its mark, its speck or its name, an outpost by its own,
 * looked at there, one of the server's places or a site the same, and a
 * nation by its name. The land is no part of it.
 */
export function abroadTargets(projection: Projection, abroad: Abroad, labels: AbroadPlan, home: HomeNation | null, open: string | null): Target[] {
  const { zoom, ppb } = projection
  const ring = outpostRing(zoom)
  const targets: Target[] = []
  const marked = (town: AbroadTown): { at: Point; r: number } | null => {
    if (town.home) {
      if (isServerKind(town.kind)) {
        const scale = serverScale(zoom, town.kind)
        return scale ? { at: town.home, r: TRADING_R * scale } : town.kind === 'trading' ? { at: town.home, r: 3 } : null
      }
      if (abroadSite(town) && zoom >= SITES_FROM) return { at: town.home, r: SITE_R * siteScale(zoom) }
      const mark = homeMark(zoom, town)
      if (mark) return { at: town.home, r: Math.max(mark.r, mark.ring) }
    }
    const speck = !isServerKind(town.kind) && !town.nation && isDot(town, ppb, open) ? abroadCentre(town) : null
    return speck ? { at: speck, r: 2.3 } : null
  }
  for (const town of abroad.towns) {
    if (!onPage(projection, town)) continue
    const mark = marked(town)
    const name = shownName(labels.towns.get(town.slug))
    const selection = { kind: 'abroad' as const, slug: town.slug }
    if (mark || name) {
      const [x, y] = mark ? projection.project(mark.at) : [0, 0]
      targets.push({ pick: { selection }, mark: mark ? { x, y, r: mark.r } : null, name })
    }
    if (ring === null || !town.home) continue
    for (const { part, index } of outpostsOn(projection, town)) {
      const [x, y] = projection.project(part.centre)
      targets.push({ pick: { selection, focus: part.bounds }, mark: { x, y, r: ring }, name: shownName(labels.outposts.get(`${town.slug}/${index}`)) })
    }
  }
  for (const [slug, label] of labels.nations) {
    const page = slug || (home ? worldSlug(home.name) : null)
    const name = shownName(label)
    if (page && name) targets.push({ pick: { selection: { kind: 'nation', slug: page } }, name, exact: true })
  }
  return targets
}

/** The home of a town of no nation: a disc half pale, half dark, as its edge is by turns; open, all dark. */
export function FreeMark({ x, y, r, ink = FREE_TOWN.line, opacity = 1, open = false, children }: { x: number; y: number; r: number; ink?: string; opacity?: number; open?: boolean; children?: ReactNode }) {
  return (
    <g opacity={opacity}>
      {children}
      <circle cx={x} cy={y} fill={ink} r={r + 1} stroke={FREE_TOWN.pale} strokeWidth={1} />
      {open ? null : <path d={`M${x.toFixed(1)} ${(y - r).toFixed(1)}a${r} ${r} 0 0 0 0 ${2 * r}Z`} fill={FREE_TOWN.pale} />}
    </g>
  )
}

/** A pennant as a path: a small flag with a swallowtail, its hoist at (x, y). */
const pennantPath = (x: number, y: number, width: number, height: number): string =>
  `M${x.toFixed(1)} ${y.toFixed(1)}h${width.toFixed(1)}l${(-height * 0.4).toFixed(1)} ${(height / 2).toFixed(1)}l${(height * 0.4).toFixed(1)} ${(height / 2).toFixed(1)}h${(-width).toFixed(1)}Z`

const cnHit = (...names: (string | undefined)[]) => names.filter(Boolean).join(' ')

/** From here out, Azania's towns glow as discs about their homes; nearer, as a casing about their claims. */
const GLOW_DISCS_BELOW = -4

/**
 * Under the viewer's own nation's towns, while the world is drawn around
 * them: a glow (Azania's saffron, another nation's own colour: `line`,
 * `light`), so theirs reads at once among the others; under nobody's for a
 * visitor. Far out, where a
 * town is a few pixels, a soft disc about each home, under its lozenge;
 * nearer, a casing about its claims. The live map draws the casing with
 * the ground and the discs over it, under the lozenges, where they keep
 * their size mid-zoom as the lozenges do (leaflet/canvas.tsx → OnTop);
 * `part` says which this one is, and without it, it's whichever the zoom
 * calls for.
 */
export function HomeGlow({
  projection,
  towns,
  part,
  line = GROUND.saffron,
  light = GROUND.saffronLight,
}: {
  projection: Projection
  towns: { home: Point | null; bounds: Bounds | null; claims: Outline[] }[]
  part?: 'casing' | 'discs'
  line?: string
  light?: string
}) {
  const { zoom } = projection
  const discs = zoom < GLOW_DISCS_BELOW
  if (part && (part === 'discs') !== discs) return null
  const f = affineOf(projection)
  const shown = towns.filter((town) => town.bounds && boundsTouch(town.bounds, projection.bounds))
  if (discs) {
    const r = zoom <= -6 ? 7 : 6
    const homes = shown.map((town) =>
      at(f, town.home ?? [(town.bounds!.minX + town.bounds!.maxX) / 2, (town.bounds!.minZ + town.bounds!.maxZ) / 2]),
    )
    if (!homes.length) return null
    // A disc apiece, so each keeps its size about its home mid-zoom as the lozenge over it does; the
    // fills washed as one and the rims as one, so where two discs meet they merge, as one path's would.
    return (
      <g className="az-home-glow" pointerEvents="none">
        <g opacity={0.5}>
          {homes.map(([x, y], i) => (
            <circle key={i} {...upright(x, y)} cx={x} cy={y} fill={light} r={r} />
          ))}
        </g>
        <g opacity={0.6}>
          {homes.map(([x, y], i) => (
            <circle key={i} {...upright(x, y)} cx={x} cy={y} fill="none" r={r} stroke={line} strokeWidth={1} />
          ))}
        </g>
      </g>
    )
  }
  let d = ''
  for (const town of shown) for (const claim of town.claims) d += ringPath(claim, f, 0.75)
  if (!d) return null
  return (
    <path
      className="az-home-glow"
      d={d}
      fill="none"
      pointerEvents="none"
      stroke={light}
      strokeLinejoin="round"
      strokeOpacity={0.5}
      strokeWidth={zoom <= -2 ? 4 : 5}
    />
  )
}

/** From here out, the stances' glow is discs about the towns' homes; nearer, a casing about their claims. */
const STANCE_DISCS_BELOW = -4.5

/**
 * Under the towns of every nation Azania holds a stance toward, while the
 * diplomacy is drawn: a glow in the stance's colour, as Azania's own towns
 * glow saffron (HomeGlow), so the friends and the foes read on the map at
 * every zoom. Far out, where a town is a few pixels and its claims can
 * carry no wash, a soft disc about each home, and a nation's towns run
 * together into one patch of its colour, which is how an atlas shows a
 * country at the scale of the world; nearer, a casing about the claims,
 * under the claims themselves, so an ally's border is a green band and an
 * enemy's a red one. One path per stance, so it costs a few elements
 * however many towns there are; drawn with the ground, so mid-zoom it
 * scales as the claims do.
 */
export function StanceGlow({
  projection,
  abroad,
  styleOf,
}: {
  projection: Projection
  abroad: Abroad
  styleOf: (nation: string | null) => NationStyle
}) {
  const { zoom, ppb } = projection
  const f = affineOf(projection)
  const discs = zoom < STANCE_DISCS_BELOW
  const byStance = new Map<string, { line: string; d: string }>()
  for (const town of abroad.towns) {
    if (!town.nation || isServerKind(town.kind) || !onPage(projection, town)) continue
    const style = styleOf(town.nation)
    if (!style.stance || style.stance === 'neutral') continue
    const entry = byStance.get(style.stance) ?? { line: style.line, d: '' }
    byStance.set(style.stance, entry)
    if (discs) {
      const centre = abroadCentre(town)
      if (centre) entry.d += dot(at(f, centre))
    } else entry.d += claimsPath(town, f, projection.bounds, ppb)
  }
  if (byStance.size === 0) return null
  const r = zoom <= -6 ? 6.5 : 5.5
  return (
    <g className="az-stance-glow" pointerEvents="none">
      {[...byStance].map(([stance, { line, d }]) =>
        d ? (
          <path
            d={d}
            fill="none"
            key={stance}
            stroke={line}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={discs ? 0.45 : 0.4}
            strokeWidth={discs ? r * 2 : zoom <= -2 ? 5 : 6}
          />
        ) : null,
      )}
    </g>
  )
}

/** Where to look for a town abroad: the claim holding its home, else its home up close. */
export const abroadTownTarget = (town: AbroadTown): { bounds: Bounds } | { centre: Point; zoom: number } | null => {
  const bounds = abroadHomeBounds(town)
  if (bounds) return { bounds }
  return town.home ? { centre: town.home, zoom: 0 } : null
}
