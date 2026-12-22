import type { Variant } from '../types'
import { Blossom } from './Blossom'

/**
 * Cherry Blossom on the Times: the GirlieTea column is still the paper's
 * Opinion — same grid, same kicker, same byline — set as GirlieTown would
 * have it: on a flat pink sheet, in the bubbly face. The style switches on
 * the Times' box with that pink and no edge, prints headline and text in a
 * plum so dark it is nearly ink, and takes over the blackletter too, so the
 * desk's name and the first letter of a post are bubbly with the rest. The
 * running text stays in the paper's own Newsreader. The blossom stands
 * beside the kicker as the column's badge.
 */
export const blossomTimes: Variant<'times'> = {
  colours: {
    'accent-ink': 'var(--color-blossom-berry)',
    accent: 'var(--color-blossom-berry)',
    'accent-wash': 'var(--color-blossom-200)',
    'story-ink': 'var(--color-blossom-900)',
    'story-quiet': 'var(--color-blossom-mauve)',
    hairline: 'var(--color-blossom-300)',
    // Fredoka is wide and round: smaller, lighter and not squeezed.
    'headline-size': '0.85',
    'headline-weight': '600',
    'headline-tight': '0',
  },
  fonts: {
    display: 'var(--font-bubbly)',
    label: 'var(--font-bubbly)',
    plate: 'var(--font-bubbly)',
  },
  box: {
    'box-ground': 'var(--color-blossom-tea)',
    'box-edge': 'var(--color-blossom-tea)',
    'box-rim': '0px',
  },
  Mark: Blossom,
}
