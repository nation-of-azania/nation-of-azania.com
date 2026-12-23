/**
 * Designs and article types. Code, not content: each design is a complete
 * look (chrome, landing page, article page) built in
 * src/components/designs/<design>, and each has its own article types. Every
 * top-level context picks a design; everything below it inherits that design.
 *
 * Adding a design: add it here, build its views (src/components/designs/types.ts
 * says which), and add them to DESIGN_VIEWS in src/components/designs/index.ts.
 */

export const DESIGNS = {
  gazette: {
    label: 'Gazette: the Government of Azania',
    types: ['dispatch', 'decree', 'statement', 'explanation', 'notice'],
  },
  times: {
    label: 'Times: newspaper',
    types: ['news', 'feature', 'analysis', 'opinion'],
  },
  international: {
    label: 'International: initiatives among nations',
    types: ['announcement', 'standard', 'resolution', 'report', 'case-study'],
  },
  underground: {
    label: 'Underground: illegal papers',
    types: ['leaflet', 'leak', 'manifesto', 'story', 'worry', 'small-ad'],
  },
  hub: {
    label: 'Azeegle News: licensed press from abroad, a branch for each nation',
    types: ['news', 'feature', 'analysis', 'opinion'],
  },
} as const satisfies Record<string, { label: string; types: readonly string[] }>

export type Design = keyof typeof DESIGNS

/** Every article type, by value. The first type of each design is its default. */
export const TYPE_LABELS = {
  dispatch: 'Dispatch',
  decree: 'Decree',
  statement: 'Statement',
  explanation: 'Explanation',
  notice: 'Notice',
  news: 'News',
  feature: 'Feature',
  analysis: 'Analysis',
  opinion: 'Opinion',
  announcement: 'Announcement',
  standard: 'Standard',
  resolution: 'Resolution',
  report: 'Report',
  'case-study': 'Case study',
  leaflet: 'Leaflet',
  leak: 'Leak',
  manifesto: 'Manifesto',
  story: 'Story',
  worry: 'Worry',
  'small-ad': 'Small ad',
} as const satisfies Record<(typeof DESIGNS)[Design]['types'][number], string>

export type ArticleType = keyof typeof TYPE_LABELS

export const isDesign = (value: unknown): value is Design =>
  typeof value === 'string' && value in DESIGNS

export const typesOf = (design: Design): readonly ArticleType[] => DESIGNS[design].types

export const defaultTypeOf = (design: Design): ArticleType => DESIGNS[design].types[0]

/**
 * Designs whose writers are anonymous unless a byline says otherwise: an
 * article without one is unsigned there, wherever it is credited (its page,
 * feeds, link previews, Discord), rather than falling back to the account
 * that wrote it.
 */
export const isUnsignedDesign = (design: unknown): boolean => design === 'underground'

/**
 * Azeegle News, where licensed firms from abroad write (src/press/licence.ts).
 * Nobody but staff publishes there, whatever they were granted
 * (src/access/scope.ts).
 */
export const isForeignDesign = (design: unknown): boolean => design === 'hub'

/**
 * The papers written by Azania's own people: nobody from outside writes in
 * them, but where a context is open to invited guests (Contexts →
 * openToGuests), as the Times' Guest Column is.
 */
export const isNationalDesign = (design: unknown): boolean => design === 'gazette' || design === 'times'

/**
 * How many of a front page's latest articles a design asks for. A front is
 * a choice of a few; an underground paper's is a notice board, where most
 * pieces are a few sentences long and are read where they hang.
 */
export const frontLength = (design: Design): number => (design === 'underground' ? 30 : 9)
