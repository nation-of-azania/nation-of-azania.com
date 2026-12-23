import { setWord } from './letters'

/**
 * Azeegle's mark, as drawn: monoline letters with round ends, on one
 * baseline. One thing in it is Azania's and one is the company's. The eye
 * of each middle "e" has the nation's sun on the horizon, half up over the
 * bar (or, seen the other way, the name is looking at you). The A is the
 * lamp it all started with: a domed tower on two feet, its lamp room lit,
 * kept over the town since the first night. Data only, so
 * the site's components (./Wordmark.tsx) and the link-preview cards, which
 * no stylesheet reaches (src/components/og), draw the same letters.
 *
 * public/azeegle/icon.svg is the symbol on its tile, and the PNGs beside it
 * are pictures of it: change them with it.
 */

/** The name: 685 wide, its capitals 142 tall over the baseline at 140, the g reaching 173. */
export const WORDMARK = {
  viewBox: '0 -4 685 182',
  ratio: 685 / 182,
  /** The letters' strokes, in order, and how thick they are. */
  letters:
    'M11.5 128.5L31.6 31.8A28 28 0 0 1 86.4 31.8L106.5 128.5M136.5 51.5H193.5L136.5 128.5H193.5M303 96.5A39.5 39.5 0 1 0 283.8 124.2M410 96.5A39.5 39.5 0 1 0 390.8 124.2M438.5 90A39.5 39.5 0 1 1 517.5 90A39.5 39.5 0 1 1 438.5 90ZM517.5 51.5V141A39.5 32.5 0 0 1 441.5 153M551.5 9.5V112Q551.5 128.5 567.5 128.5M673 96.5A39.5 39.5 0 1 0 653.8 124.2',
  weight: 23,
  /** The crossbars of the A and the three e's, a little lighter. */
  bars: 'M19.5 90H98.5M225.5 99H303M332.5 99H410M595.5 99H673',
  barWeight: 18,
  /** The middle e's: where each sun sits on its bar, its radius, and that of the eye about it. */
  suns: [264, 371],
  horizon: 90.5,
  sun: 15,
  eye: 28,
} as const

/** The room between the name and a product's. */
const SPACE = 42

/** The name with a product's after it ("Maps", "Gov"): any word, in the same hand (./letters.ts). */
export function lockup(product: string) {
  const start = 685 + SPACE
  const { letters, width } = setWord(product)
  return {
    viewBox: `0 -4 ${start + width} 182`,
    ratio: (start + width) / 182,
    letters: letters.map((letter) => ({ ...letter, x: start + letter.x })),
  }
}

/** The symbol: the A alone, on a 64 grid. */
export const SYMBOL = {
  tower: 'M11 56L19.8 17.7A12.5 12.5 0 0 1 44.2 17.7L53 56',
  weight: 10,
  bar: 'M14.9 39H49.1',
  barWeight: 8,
  lamp: 'M20.3 36L24.1 19A7.9 7.9 0 0 1 39.9 19L43.7 36Z',
} as const

/** A half sun of the given radius, sitting on the horizon at (cx, y). */
export const halfSun = (cx: number, y: number, r: number): string =>
  `M${cx - r} ${y}A${r} ${r} 0 0 1 ${cx + r} ${y}Z`
