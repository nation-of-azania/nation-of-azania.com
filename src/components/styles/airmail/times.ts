import type { Variant } from '../types'
import { Plane } from './Plane'

/**
 * Airmail on the Times: the guest column is a letter from abroad that the
 * paper opens on its own pages. The post keeps the Times' grid, headline
 * face and byline, and lies on the Times' box dressed as an envelope: a
 * cream ground a shade warmer than the newsprint, and an edge of airmail
 * chevrons — the writer's cobalt beside the paper's own cinnabar, the two
 * taking turns — so it says at a glance that this is a guest's post the
 * Times hosts. The letter itself is written in cobalt, and its kickers are
 * typed, like a postmark. "From abroad" is printed over every post, with the
 * paper plane beside it, and the column's standing note under the byline.
 */
export const airmailTimes: Variant<'times'> = {
  colours: {
    'accent-ink': 'var(--color-airmail-700)',
    accent: 'var(--color-airmail-800)',
    'accent-wash': 'var(--color-airmail-200)',
    'story-ink': 'var(--color-airmail-900)',
    'story-quiet': 'var(--color-airmail-500)',
    hairline: 'var(--color-airmail-300)',
    'headline-size': '1',
    'headline-weight': '700',
    'headline-tight': '1',
  },
  fonts: { label: 'var(--font-typewriter)' },
  box: {
    'box-ground': 'var(--color-airmail-cream)',
    'box-edge':
      'repeating-linear-gradient(-45deg, var(--color-airmail-700) 0 11px, var(--color-airmail-cream) 11px 22px, var(--color-cinnabar) 22px 33px, var(--color-airmail-cream) 33px 44px)',
    'box-rim': '7px',
  },
  Mark: Plane,
  tag: 'From abroad',
  note: 'A guest column: the writer’s views are their own, not the Times’.',
}
