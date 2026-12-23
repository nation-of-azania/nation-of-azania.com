import type { CSSProperties } from 'react'

import type { Design } from '@/contexts/designs'

/**
 * The slots a style can fill: for each design, the few places it already
 * sets an accent, as CSS custom properties its components read
 * (`text-(--accent-ink)`, `bg-(--accent)`, …). The values here are the
 * design's own, applied at its shell's root, so an unstyled page looks
 * exactly as the design drew it. They are colours, but for the few that say
 * how the Times sets a headline. A style variant (src/components/styles)
 * gives every slot of a design a value of its own, and the styled element
 * carries them inline (see `dress`). Beyond colours, a variant may swap the
 * design's faces (DESIGN_FACES) and switch on its box (DESIGN_BOXES).
 */
export const DESIGN_SLOTS = {
  gazette: {
    /** The name of the office an entry comes from, and its mark. */
    'accent-ink': '#0a1b2a',
    /** Hairlines in a figure. */
    accent: '#b4c0c8',
    /** The ground of a picture still loading, and of a map's or a player's plate. */
    'accent-wash': '#eef2f4',
    /** What is in force: the words, and a map's claims. */
    'seal-ink': 'var(--color-gazette-red)',
    /** The bar over what is in force. */
    seal: 'var(--color-gazette-red)',
  },
  times: {
    /** Kickers, links, the first letter of a story and the square that ends it. */
    'accent-ink': 'var(--color-cinnabar)',
    /** The heavy rules: over a byline, over a quotation. */
    accent: 'var(--color-news-900)',
    /** The ground of a well: a panel, a monogram, a player's portrait. */
    'accent-wash': 'var(--color-news-100)',
    /** Headlines and running text. */
    'story-ink': 'var(--color-news-900)',
    /** Names, dates, captions. */
    'story-quiet': 'var(--color-news-500)',
    /** Hairlines. */
    hairline: 'var(--color-news-300)',
    /**
     * How the headline face is set, for a style that swaps it: its size
     * beside Newsreader's, its weight, and how much of the tight setting
     * Newsreader takes it is given (1 all of it, 0 none).
     */
    'headline-size': '1',
    'headline-weight': '700',
    'headline-tight': '1',
  },
  // The registry's slate: no style has an International variant yet.
  international: {
    /** A record number's badge, an initiative's level line. */
    'accent-ink': '#4a5566',
    /** Rules, badge borders, an initiative tile's bar. */
    accent: '#4a5566',
    /** The emblem frame. */
    'accent-wash': '#edeef0',
  },
  // The underground press: no style has a variant yet, but every paper prints
  // its `accent` in a second ink of its own (src/components/underground/inks.ts).
  underground: {
    /** Labels, links, rules, headlines: the duplicator's violet. */
    'accent-ink': 'var(--color-aniline-700)',
    /** The second ink, for fills, shadows and halftones; too light to set text in. */
    accent: 'var(--color-drum-blaze)',
    /** The emblem frame. */
    'accent-wash': 'var(--color-stock-canary)',
  },
  // Foreign press: the firm's page in its own black; no style has a variant.
  hub: {
    /** Kickers and links on a firm's page. */
    'accent-ink': 'var(--color-azeegle-ink)',
    /** The rules of a firm's page. */
    accent: 'var(--color-azeegle-ink)',
    /** A well in it: a picture still loading, a monogram, a plate. */
    'accent-wash': 'var(--color-azeegle-haze)',
  },
} as const satisfies Record<Design, Record<string, string>>

/**
 * The site's base dress, on the body (src/app/(frontend)/layout.tsx): what
 * the pages outside every paper read the first design's slots for, which are
 * signing in, the account, an error. It was the Gazette's until the Gazette
 * moved out.
 */
export const BASE_SLOTS = {
  'accent-ink': 'var(--color-saffron-600)',
  accent: 'var(--color-saffron-400)',
  'accent-wash': 'var(--color-sand-100)',
  'seal-ink': 'var(--color-coral-700)',
  seal: 'var(--color-coral-600)',
} as const satisfies Record<keyof typeof DESIGN_SLOTS.gazette, string>

export type Slots<D extends Design> = Record<keyof (typeof DESIGN_SLOTS)[D], string>

export type Face = 'display' | 'label' | 'body' | 'plate'

/**
 * The faces a style can swap: for each design, the font tokens (globals.css)
 * its components set type in. `display` is behind headlines and names,
 * `label` behind kickers, tags and eyebrows (`font-label`: the body face,
 * until a style says otherwise), `body` behind running text and `plate`, in
 * the one design that has a face for it, behind the name of a desk and the
 * first letter of a story. A variant that sets a face overrides the token on
 * the styled element, so every component beneath changes face without
 * knowing.
 */
export const DESIGN_FACES = {
  gazette: { display: '--font-display', label: '--font-label', body: '--font-body' },
  times: { display: '--font-news', label: '--font-label', body: '--font-story', plate: '--font-nameplate' },
  international: { display: '--font-record', label: '--font-mono', body: '--font-body' },
  underground: { display: '--font-stencil', label: '--font-typewriter', body: '--font-typewriter' },
  hub: { display: '--font-azeegle', label: '--font-body', body: '--font-body' },
} as const satisfies Record<Design, Record<Exclude<Face, 'plate'>, `--font-${string}`> & { plate?: `--font-${string}` }>

/** A font-family value for each face a variant swaps, such as `var(--font-bubbly)`. */
export type Faces = Partial<Record<Face, string>>

/**
 * The box a design offers: a post set on a sheet of its own — on its page
 * from the masthead to the footer, in a listing the whole card. Listed per
 * design are the slots it paints the box with; a variant switches the box on
 * by giving each a value (`box` in ./types.ts). A design without an entry
 * has no box to switch on.
 */
export const DESIGN_BOXES = {
  /**
   * An office's own paper, beside the Government's strip: its ground, its
   * ink, a quieter ink and its hairlines (src/components/gazette/gazette.css
   * → `.gz-styled`). In a list the paper stays white and only the ink is used.
   */
  gazette: ['record-ground', 'record-ink', 'record-quiet', 'record-line'],
  /**
   * The sheet's ground (a colour), its edge (a colour, or an image such as
   * Airmail's chevrons) and how wide the edge runs (a length; `0px` for a
   * sheet without one). See src/components/times/sheet.tsx.
   */
  times: ['box-ground', 'box-edge', 'box-rim'],
} as const satisfies Partial<Record<Design, readonly string[]>>

export type BoxedDesign = keyof typeof DESIGN_BOXES

/** A value for every slot of a design's box; `never` where the design has none. */
export type BoxSlots<D extends Design> = D extends BoxedDesign
  ? Record<(typeof DESIGN_BOXES)[D][number], string>
  : never

/** Named slots as inline custom properties, `{ '--accent-ink': … }`. */
const asVars = (slots: object): CSSProperties =>
  Object.fromEntries(
    Object.entries(slots).map(([slot, value]) => [`--${slot}`, value]),
  ) as CSSProperties

/** The base dress as inline custom properties. */
export const baseVars = (): CSSProperties => asVars(BASE_SLOTS)

/** A design's slots as inline custom properties: its own values, or a variant's. */
export function slotVars<D extends Design>(design: D, values?: Slots<D>): CSSProperties {
  return asVars(values ?? (DESIGN_SLOTS[design] as Slots<D>))
}

/** A variant's box colours as inline custom properties, `{ '--box-ground': … }`; nothing while the box is off. */
export const boxVars = <D extends Design>(box?: BoxSlots<D>): CSSProperties =>
  box ? asVars(box) : {}

/**
 * A variant's faces as inline overrides of the design's font tokens.
 * Headlines and labels read their token through `font-display`, `font-label`
 * and the like, but running text inherits the body's face, so a body swap
 * also restates it on the element.
 */
export function faceVars<D extends Design>(design: D, faces?: Faces): CSSProperties {
  if (!faces) return {}
  const tokens: Partial<Record<Face, string>> = DESIGN_FACES[design]
  const vars: Record<string, string> = {}
  for (const face of Object.keys(tokens) as Face[]) {
    const value = faces[face]
    const token = tokens[face]
    if (token && value) vars[token] = value
  }
  if (faces.body) vars.fontFamily = `var(${tokens.body})`
  return vars as CSSProperties
}
