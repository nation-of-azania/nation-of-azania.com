import type { CSSProperties } from 'react'

import { DESIGN_SLOTS, slotVars } from '@/components/styles/slots'
import type { Context } from '@/payload-types'

/**
 * The second ink. A duplicator prints one colour to a drum, and each
 * underground paper has whichever drum it could lay hands on: with no field
 * to choose one, a context's slug decides, so two papers seldom look alike
 * and a paper always looks like itself. A sub-context (a column, or a paper
 * sharing another's press) takes a drum of its own the same way.
 *
 * To choose a paper's ink rather than leave it to its slug, name it in CHOSEN.
 */
const DRUMS = {
  blaze: 'var(--color-drum-blaze)',
  fern: 'var(--color-drum-fern)',
  teal: 'var(--color-drum-teal)',
  cerise: 'var(--color-drum-cerise)',
} as const

export type Drum = keyof typeof DRUMS

/** Slugs whose ink was picked by hand. */
const CHOSEN: Record<string, Drum> = {}

export function drumOf(slug: string | null | undefined): Drum {
  if (!slug) return 'blaze'
  const names = Object.keys(DRUMS) as Drum[]
  let sum = 7
  for (const letter of slug) sum = (sum * 31 + letter.charCodeAt(0)) % 9973
  return CHOSEN[slug] ?? names[sum % names.length]
}

/** The design's slots with a context's own second ink in `--accent`. */
export const inkVars = (context: Pick<Context, 'slug'> | null | undefined): CSSProperties =>
  slotVars('underground', {
    ...DESIGN_SLOTS.underground,
    accent: DRUMS[drumOf(context?.slug)],
  })
