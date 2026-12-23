import type { Variant } from '../types'
import { Blossom } from './Blossom'

/**
 * Cherry Blossom on the Gazette: a GirlieTown statement is still an
 * official record of Azania, so the strip, its number and the crest stay the
 * Government's, and the text is set in the Gazette's own face. Beside them
 * the paper is blossom pink, printed in dark cherry, the titles and the
 * town's name go bubbly, and the town's blossom stands before the name. In
 * a list only the title and the name are hers.
 */
export const blossomGazette: Variant<'gazette'> = {
  colours: {
    'accent-ink': 'var(--color-blossom-800)',
    accent: 'var(--color-blossom-400)',
    'accent-wash': 'var(--color-blossom-200)',
    'seal-ink': 'var(--color-blossom-700)',
    seal: 'var(--color-blossom-400)',
  },
  fonts: { display: 'var(--font-bubbly)', label: 'var(--font-bubbly)' },
  box: {
    'record-ground': 'var(--color-blossom-100)',
    'record-ink': 'var(--color-blossom-900)',
    'record-quiet': 'var(--color-blossom-mauve)',
    'record-line': 'var(--color-blossom-400)',
  },
  Mark: Blossom,
}
