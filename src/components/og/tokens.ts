import type { Drum } from '@/components/underground/inks'
import type { Sheet } from '@/components/underground/sheets'
import type { Design } from '@/contexts/designs'
import type { StyleId } from '@/contexts/styles'

/**
 * What the link-preview cards (./index.tsx) draw with. Satori renders the
 * cards off the DOM, where no stylesheet reaches, so the design tokens of
 * src/app/(frontend)/globals.css are restated here as literal values. Keep
 * the two in step: a colour changed there is changed here.
 */

/** Font families, by the names the card fonts are registered under (src/app/(frontend)/og/fonts). */
export const FACE = {
  /**
   * The Gazette's one family, in the widths it uses: Satori knows weights
   * and no widths, so each width is a family of its own here. Regular and
   * Bold for text, the wide cut (ExtraBold) for titles, the widest for the
   * name (Black) and the number (ExtraBold), the narrow one (ExtraBold) for
   * numbers of more than one figure.
   */
  encodeSans: 'Encode Sans',
  encodeSansWide: 'Encode Sans SemiExpanded',
  encodeSansWidest: 'Encode Sans Expanded',
  encodeSansNarrow: 'Encode Sans Condensed',
  /** The nation's own serif, on the card for everything that isn't a paper's. */
  alegreya: 'Alegreya',
  /** The Times' nameplate and desks: Bold. */
  grenzeGotisch: 'Grenze Gotisch',
  /** The Times' text serif: Bold for headlines, Regular for a standfirst. */
  newsreader: 'Newsreader',
  /** The Times' small print: Bold for kickers and names, Regular for dates. */
  archivo: 'Archivo',
  /** The body and label face of the registry and the maps. */
  sourceSans: 'Source Sans 3',
  /** The registry's record serif (Medium). */
  plexSerif: 'IBM Plex Serif',
  /** The registry's mono, for numbers, dates and labels. */
  plexMono: 'IBM Plex Mono',
  /** Cherry Blossom's bubbly face: Medium, SemiBold. */
  fredoka: 'Fredoka',
  /** The typewriter: Bold for the guest column's kickers and tag, Regular and Bold for the underground's text. */
  courierPrime: 'Courier Prime',
  /** The underground press's stencil: ExtraBold. */
  stickNoBills: 'Stick No Bills',
} as const

export const COLOR = {
  white: '#ffffff',
  // Ground: whitewash, and dry earth bleached by the sun.
  sand50: '#fbf8f1',
  sand100: '#f5efe2',
  sand200: '#ebe2cd',
  sand300: '#d6c9ab',
  // Text: printer’s ink.
  ink900: '#16191f',
  ink700: '#353a44',
  ink500: '#555c6a',
  ink400: '#666e7d',
  // Primary: the highland’s indigo.
  sea950: '#0a1b2a',
  sea900: '#0f2638',
  sea800: '#14334b',
  sea700: '#1a4461',
  // Accent: the sun’s saffron.
  saffron600: '#96600f',
  saffron400: '#d8962c',
  saffron300: '#e8b65c',
  saffron200: '#f2d59a',
  // Seal: the red of roof tiles and sealing wax.
  coral700: '#a63727',
  coral600: '#bb4631',
  // The flag of Azania (src/components/site/Flag.tsx): red above, yellow below, an orange sun.
  flagRed: '#ca1a0a',
  flagYellow: '#ffce00',
  flagOrange: '#f9801d',
  // The Azania Gazette: the flag's three as it prints them, a number painted over, and its quiet ink (src/components/gazette/gazette.css).
  gazetteRed: '#b62e23',
  gazetteOrange: '#ffcb90',
  gazetteYellow: '#ffd13a',
  gazetteOver: '#a0521b',
  gazetteSoft: '#3f5160',
  // The Azanian Times: black ink and cinnabar on newsprint.
  cinnabar: '#a3271a',
  cinnabarLine: '#d98a80',
  news50: '#f3f4f2',
  news100: '#e8eae7',
  news300: '#b9bdbb',
  news500: '#4a4e52',
  news900: '#16181a',
  // International: registry paper, graphite, verdigris, and the slate accent slots.
  paper50: '#f8f8f5',
  paper100: '#f1f1ed',
  paper200: '#e4e4de',
  paper300: '#cfcfc6',
  graphite900: '#1b1e22',
  graphite700: '#3a3f46',
  graphite500: '#5c636d',
  verdigris800: '#224b45',
  verdigris700: '#2b5f57',
  verdigris600: '#357166',
  verdigris100: '#e6f0ed',
  slate: '#4a5566',
  slateWash: '#edeef0',
  // Cherry Blossom: GirlieTown's roses, petals and cherry planks.
  blossom900: '#3d0b24',
  blossom800: '#7d2353',
  blossom700: '#9b2f5e',
  blossom600: '#b24070',
  blossom400: '#e58fb3',
  blossom300: '#f2b4cb',
  blossom200: '#f8d3e0',
  blossom100: '#fbe7ee',
  // GirlieTea's sheet in the Times: its ground, its kickers, its names and dates.
  blossomTea: '#fbe3ec',
  blossomBerry: '#8a1c52',
  blossomMauve: '#6e2a4b',
  // Airmail: the guest column's cobalt ink, its quiet names and dates, its onionskin and its envelope.
  airmail900: '#122a5e',
  airmail800: '#1b3f8f',
  airmail700: '#2552b4',
  airmail500: '#46567e',
  airmail200: '#e3ecfa',
  airmailCream: '#fcf5e4',
  // Azeegle: the maps' maker, whose blue their masthead is, and the lamp and sky in its name.
  azeegleInk: '#0b2a40',
  azeegleSea: '#0f5f93',
  azeegleHaze: '#eef6fa',
  azeegleMute: '#47627a',
  azeegleLamp: '#f6a81f',
  azeegleSky: '#cfe6f3',
  // The underground press: the duplicator's violet, and the paper's own pulp.
  aniline900: '#24143f',
  aniline700: '#4a2a8a',
  aniline500: '#5f4694',
  stockPulp: '#e7e3da',
  cork: '#cdb390',
  corkDark: '#c4a987',
  corkLight: '#d5bd9b',
  // Azeegle News: the Government's stamp on a licensed firm's article.
  stamp: '#27478f',
  stampDeep: '#172c5c',
  stampStop: '#a3271a',
} as const

/** The stock each kind of underground sheet is printed on, and the second ink on each drum. */
export const STOCK_COLOR: Record<Sheet, string> = {
  leaflet: '#f3e6a1',
  leak: '#dbe8d2',
  manifesto: '#f7cfbd',
  story: '#f1f1ec',
  worry: '#f7f2e6',
  'small-ad': '#dce6ee',
}
export const DRUM_COLOR: Record<Drum, string> = {
  blaze: '#ff5a36',
  fern: '#27a35a',
  teal: '#12a0b4',
  cerise: '#ee4a8b',
}

/**
 * The colour a design is known by: what Discord paints down the side of an
 * embed (`theme-color`). The Gazette's red, the Times' cinnabar, the
 * registry's verdigris, the underground's violet, Azeegle's blue for its
 * news hub.
 */
export const DESIGN_THEME: Record<Design, string> = {
  gazette: COLOR.gazetteRed,
  times: COLOR.cinnabar,
  international: COLOR.verdigris700,
  underground: COLOR.aniline700,
  hub: COLOR.azeegleSea,
}

/** A style's own colour, taking the design's place on anything it dresses. */
export const STYLE_THEME: Record<StyleId, string> = {
  blossom: COLOR.blossom600,
  airmail: COLOR.airmail700,
}

export const themeColorOf = (design: Design, style: StyleId | null): string =>
  (style && STYLE_THEME[style]) || DESIGN_THEME[design]

/** The size of every card, in px: what Open Graph consumers expect. */
export const CARD = { width: 1200, height: 630 } as const

/**
 * The byline head's size on a card. A Minecraft head is 8×8 skin pixels, so
 * 64 lands each on 8 whole pixels, and the skin service is asked for exactly
 * this size, so nothing is resampled on the way.
 */
export const HEAD_PX = 64

/** The panel a featured image fills, by design; the loader crops to it so nothing is cropped twice. */
export const PICTURE: Record<Design, { width: number; height: number }> = {
  gazette: { width: 330, height: 510 },
  times: { width: 430, height: 448 },
  international: { width: 348, height: 418 },
  underground: { width: 400, height: 404 },
  hub: { width: 380, height: 380 },
}

/** The map on an Azeegle Maps card (./maps.tsx): drawn at exactly this size by renderClip, so nothing is scaled. */
export const MAP_PICTURE = { width: 760, height: 555 } as const
