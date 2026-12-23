import type { Ink, PlaceGroup, RoadKind, Stance } from './registry'

/**
 * What Azania Maps draws with: the site's own tokens (src/app/(frontend)/globals.css),
 * restated as literal values because most of this is painted into SVG and
 * JPEG, where no stylesheet reaches. Everything that sits on the map's
 * terrain gets a halo, since Dynmap's ground runs from deep water to
 * savanna and no single colour reads on all of it.
 */

export const GROUND = {
  /** The map's backdrop where there is no tile: the sea off the chart's edge. */
  sea: '#0f2638',
  /** Whitewash: halos behind labels, the fill of a street. */
  whitewash: '#fbf8f1',
  sand: '#f5efe2',
  ink: '#16191f',
  inkSoft: '#353a44',
  /** The deep water of the brand, for claims and the primary marks. */
  sea800: '#14334b',
  sea700: '#1a4461',
  sea500: '#2c6b93',
  saffron: '#d8962c',
  saffronLight: '#e8b65c',
  saffronDeep: '#96600f',
  coral: '#bb4631',
  coralDeep: '#a63727',
  rose: '#b24070',
  roseLight: '#e58fb3',
  lagoon: '#198a98',
  lagoonLight: '#8acbd2',
  lagoonDeep: '#0d5d69',
} as const

/**
 * The inks a highlight is drawn in (INKS in ./registry.ts): each a fill and
 * the halo that keeps it legible over the terrain. The names are the
 * palette's, the values the site's: the seal's coral, the market's
 * saffron, the deep water, the cherry grove's rose.
 */
export const INK_COLOURS: Record<Ink, { fill: string; halo: string; label: string }> = {
  red: { fill: '#c9432b', halo: '#fbf8f1', label: 'Red' },
  gold: { fill: '#e0a12f', halo: '#16191f', label: 'Gold' },
  sea: { fill: '#2b6fa3', halo: '#fbf8f1', label: 'Sea' },
  green: { fill: '#3e8f52', halo: '#fbf8f1', label: 'Green' },
  rose: { fill: '#c8457f', halo: '#fbf8f1', label: 'Rose' },
  ink: { fill: '#16191f', halo: '#fbf8f1', label: 'Ink' },
  white: { fill: '#fbf8f1', halo: '#16191f', label: 'White' },
}

/**
 * A colour per group of places, for the pins: warm for food and shops,
 * civic in the deep sea, culture in a plum, transport in the lagoon,
 * outdoors in leaf green, industry in a quarry brown.
 */
export const GROUP_COLOURS: Record<PlaceGroup, string> = {
  food: '#c9612b',
  shopping: '#b2761a',
  stay: '#8a5a9c',
  civic: '#14334b',
  culture: '#8c2f5e',
  learning: '#2b6fa3',
  transport: '#198a98',
  outdoors: '#3e8f52',
  industry: '#6b5540',
  other: '#555c6a',
}

/**
 * The colours a place's area (a building's outline) may be given instead of
 * its category's, chosen in the place's editor: strong enough to stand out
 * from the map's ground, its greens, browns and sands, and from each other.
 */
export const AREA_COLOURS = {
  white: { label: 'White', ink: '#fbf8f1' },
  yellow: { label: 'Yellow', ink: '#f2c230' },
  orange: { label: 'Orange', ink: '#ef7d22' },
  red: { label: 'Red', ink: '#d63a2f' },
  pink: { label: 'Pink', ink: '#e0559a' },
  purple: { label: 'Purple', ink: '#8b4fc4' },
  blue: { label: 'Blue', ink: '#2f74d0' },
  teal: { label: 'Teal', ink: '#1aa3a3' },
  green: { label: 'Green', ink: '#2f9e44' },
  black: { label: 'Black', ink: '#16191f' },
} as const

export type AreaColour = keyof typeof AREA_COLOURS

export const isAreaColour = (value: unknown): value is AreaColour => typeof value === 'string' && value in AREA_COLOURS

/**
 * How each class of road is drawn, Google-Maps-like: a casing under a fill,
 * widths in blocks at close zoom with a floor in pixels so a street never
 * vanishes, and a dash for the kinds that aren't paved.
 */
export type RoadStyle = {
  /** Width at 1 px per block; grows with zoom. */
  blocks: number
  /** Narrowest it is ever drawn, in px. */
  minPx: number
  maxPx: number
  fill: string
  casing: string | null
  /** A dash pattern on the fill, in multiples of the width. */
  dash?: [number, number]
  /** A second stroke laid over the fill, for a railway's sleepers. */
  over?: { colour: string; dash: [number, number] }
}

export const ROAD_STYLES: Record<RoadKind, RoadStyle> = {
  highway: {
    blocks: 7,
    minPx: 3.5,
    maxPx: 16,
    fill: GROUND.saffronLight,
    casing: GROUND.saffronDeep,
  },
  main: { blocks: 5, minPx: 2.5, maxPx: 13, fill: GROUND.whitewash, casing: '#6f7684' },
  street: { blocks: 4, minPx: 2, maxPx: 11, fill: GROUND.whitewash, casing: '#9aa0ab' },
  path: { blocks: 2, minPx: 1.5, maxPx: 6, fill: '#a98a5a', casing: null, dash: [2.5, 1.5] },
  rail: {
    blocks: 2.5,
    minPx: 2,
    maxPx: 8,
    fill: GROUND.inkSoft,
    casing: null,
    over: { colour: GROUND.whitewash, dash: [1.5, 1.5] },
  },
  iceroad: {
    blocks: 3,
    minPx: 2.5,
    maxPx: 10,
    fill: GROUND.lagoonLight,
    casing: GROUND.lagoon,
    dash: [3, 1],
  },
  canal: { blocks: 4, minPx: 2.5, maxPx: 12, fill: GROUND.sea500, casing: '#c3d3df' },
}

/**
 * What a road's lanes are painted in, drawn at true width
 * (src/components/maps/layers/RoadsLayer.tsx) and in the editor's strip
 * (src/components/maps/ui/LanesStrip.tsx): the lanes in the class's own
 * fill and its lines and kerbs in the class's casing (a line is white in
 * the build, but white on a whitewash lane is nothing), so a road with
 * lanes is the same road, only closer; the rest its own. A verge or a
 * median of grass is a leaf green that sits on the tiles' own grass; a
 * paved one a cool grey; a pavement a stone sand, a shade off the
 * whitewash of a street, so the kerb between them reads.
 */
export const LANE_PAINT = {
  grass: '#8fb46a',
  paved: '#cdd1d8',
  walk: '#e3dccc',
} as const

/** Roads draw in this order, so a national road lies over a path at a crossing. */
export const ROAD_ORDER: RoadKind[] = [
  'path',
  'canal',
  'iceroad',
  'rail',
  'street',
  'main',
  'highway',
]

/** A colour's hue, saturation and lightness, each 0–1; null for anything but #rgb or #rrggbb. */
function hslOf(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const full = match[1].length === 3 ? [...match[1]].map((c) => c + c).join('') : match[1]
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}

const hsl = (h: number, s: number, l: number): string =>
  `hsl(${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** The grey of a map's unclaimed ground: for what has no colour of its own (a nation Towny gives none, a landmark, a chart's remainder). */
export const NO_NATION = { line: '#7c828d', text: GROUND.inkSoft } as const

/**
 * A town of no nation: an edge in turns dark and pale, as a map's own
 * border is ruled, so one or the other shows on any ground, from forest to
 * snow, and no nation's plain line can be taken for it; `line` is the dark
 * and `pale` the dashes over it, `dash` as long as the gaps between. The
 * ground inside is washed pale (`fill`), and its mark is a disc half pale,
 * half dark. Kept apart from NO_NATION, which is a plain grey for much else.
 */
export const FREE_TOWN = { line: '#262b34', pale: GROUND.whitewash, text: GROUND.ink, fill: 0.2, dash: '4 4' } as const

/**
 * The colours a nation's cultures and religions are charted in
 * (src/components/maps/panels/BeliefsChart.tsx): seven of the site's own
 * hues — its sea, saffron, coral, green, plum, rose and lagoon — each
 * lifted to a chroma that reads as a colour and set at a lightness that
 * tells it from every other under red–green colour-blindness as far as
 * seven can be, against the panels' sand. Checked, not eyeballed: every
 * pair clears the normal-vision floor, the closest (green and coral, for
 * a deuteranope) sits in the band a gap and a key make legal, and both
 * are drawn. A name is given one by its hash, so a religion is the same
 * colour in every nation's chart.
 */
export const BELIEF_COLOURS = ['#00519d', '#b6770b', '#953402', '#0d6f44', '#792d80', '#ca5a87', '#009eaf'] as const

/**
 * Another nation's colour as Azania Maps draws it. The Rulercraft map paints
 * a nation in a web colour (#FF0000, #FFFF00, #000000), which would shout
 * over the nation's own sea and saffron; the hue is kept, so a nation is
 * the colour its players know it by, but the saturation is reined in and
 * the lightness kept off the extremes, and its names are set in a dark
 * shade of it that reads over the whitewash halo. A white or a black
 * nation stays pale or dark.
 */
export function nationInk(colour: string | null | undefined): { line: string; text: string } {
  const parsed = colour ? hslOf(colour) : null
  if (!parsed) return NO_NATION
  const [h, s, l] = parsed
  if (s < 0.08) {
    return { line: hsl(0, 0, clamp(l, 0.18, 0.93)), text: l > 0.6 ? GROUND.inkSoft : hsl(0, 0, clamp(l, 0.12, 0.3)) }
  }
  return { line: hsl(h, Math.min(s, 0.72), clamp(l, 0.3, 0.6)), text: hsl(h, Math.min(s, 0.7), clamp(l * 0.6, 0.18, 0.3)) }
}

/**
 * Azania's diplomacy on the map (STANCES in ./registry.ts, and neutral for
 * every nation not named): a road from green to red through a quiet grey,
 * as a reader expects of friend and foe, kept clear of the nation's own
 * sea and saffron. `fill` is how strongly a nation is washed: the friends
 * and foes deeply, so they read as the political map's colours do, and
 * the neutral hardly at all, so they recede to an edge; `text` is the
 * dark shade names are set in. A nation at war with Azania is also
 * hatched. The washes are laid over the terrain veiled in whitewash
 * (DIPLOMACY_VEIL), since the Rulercraft tiles run from forest green to
 * desert sand and no wash reads over them as it is: an ally's green was
 * one more forest.
 */
export const STANCE_COLOURS: Record<Stance | 'neutral', { line: string; text: string; fill: number }> = {
  ally: { line: '#1b7f4b', text: '#135a35', fill: 0.5 },
  friendly: { line: '#5fa052', text: '#2f6b2a', fill: 0.34 },
  neutral: { line: '#8d9199', text: '#5a606b', fill: 0.03 },
  tense: { line: '#d0981f', text: '#7a5610', fill: 0.34 },
  hostile: { line: '#d9602a', text: '#8a3a12', fill: 0.44 },
  war: { line: '#b3261e', text: '#7d1712', fill: 0.46 },
}

/**
 * The veil over the terrain while the diplomacy layer is on: the sheet
 * washed in whitewash, as an atlas prints its political map on paper
 * rather than over a photograph, so the stances' colours carry and the
 * land beneath still shows its coasts and deserts.
 */
export const DIPLOMACY_VEIL = { colour: GROUND.whitewash, opacity: 0.5 } as const

/** How strongly the stances' washes are laid on the globe, whose ground is dim already and needs no veil. */
export const GLOBE_STANCE_FILL = 0.9

/** Pixels per block at a map zoom: level 0 is 2 px per block. */
export const pixelsPerBlock = (zoom: number): number => 2 * 2 ** zoom

/** The zoom at which a block is this many pixels wide. */
export const zoomForPixelsPerBlock = (ppb: number): number => Math.log2(ppb / 2)
