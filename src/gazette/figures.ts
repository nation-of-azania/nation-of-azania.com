/**
 * How the number on the strip is set, on the page (src/components/gazette/parts.tsx)
 * and on the share card (src/components/og/gazette.tsx): one figure at Encode
 * Sans' widest, more of them at its narrowest and smaller, so that any number
 * fills the same strip.
 */

/**
 * The white to the right of each figure at weight 800, in em, at the
 * family's widest and at its narrowest: taken back, so that a number's ink
 * ends on the strip's margin whatever its last digit.
 */
const BEARING = {
  wide: [0.05, 0.077, 0.029, 0.036, 0.018, 0.03, 0.033, 0.029, 0.048, 0.055],
  narrow: [0.035, 0.056, 0.022, 0.021, 0.013, 0.016, 0.019, 0.029, 0.03, 0.039],
}

/** How large a number of one, two, three or four figures is set beside a single one. */
const SIZE = [1, 1, 0.715, 0.477, 0.36]

/** A number's size beside a single figure's, whether it takes the narrow cut, and the white after its last figure, in em. */
export function setNumber(number: number): { size: number; narrow: boolean; edge: number } {
  const figures = String(number).length
  const narrow = figures > 1
  return { size: SIZE[Math.min(figures, 4)], narrow, edge: BEARING[narrow ? 'narrow' : 'wide'][number % 10] }
}
