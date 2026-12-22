/**
 * The alphabet Azeegle's products are named in, in the same hand as the
 * name (./mark.ts): one round-ended stroke 23 thick, on a baseline at 140
 * with capitals from -2, small letters from 40, tails to 182. The whole of
 * it, so that a product to come needs only its name. Drawn rather than set
 * in a font, so a name never waits for one, nor asks a page for one.
 */

/** What a letter turns to its neighbour: an upright, a bowl, or an open side, each closer than the last. */
type Side = keyof typeof ROOM

const ROOM = { upright: 6, bowl: 4, open: 1 } as const

export type Letter = {
  /** Its strokes, from x 0. */
  d: string
  /** A crossbar, drawn as light as the name's. */
  bar?: string
  width: number
  left: Side
  right: Side
}

const letter = (width: number, left: Side, right: Side, d: string, bar?: string): Letter => ({ d, bar, width, left, right })

/** The bowl of a, b, d, g, o, p and q, 102 wide. */
const BOWL = 'M11.5 90A39.5 39.5 0 1 1 90.5 90A39.5 39.5 0 1 1 11.5 90Z'
/** The round of O and Q. */
const ROUND = 'M11.5 69A59.5 59.5 0 1 1 130.5 69A59.5 59.5 0 1 1 11.5 69Z'

const LETTERS: Record<string, Letter> = {
  a: letter(102, 'bowl', 'upright', `${BOWL}M90.5 51.5V128.5`),
  b: letter(102, 'upright', 'bowl', `${BOWL}M11.5 9.5V128.5`),
  c: letter(90, 'bowl', 'open', 'M76.4 59.7A39.5 39.5 0 1 0 76.4 120.3'),
  d: letter(102, 'bowl', 'upright', `${BOWL}M90.5 9.5V128.5`),
  e: letter(102, 'bowl', 'open', 'M90 96.5A39.5 39.5 0 1 0 70.8 124.2', 'M12.5 99H90'),
  f: letter(70, 'open', 'open', 'M58.5 9.5H54Q31.5 9.5 31.5 32V128.5M11.5 51.5H56'),
  g: letter(102, 'bowl', 'upright', `${BOWL}M90.5 51.5V141A39.5 32.5 0 0 1 14.5 153`),
  h: letter(91, 'upright', 'upright', 'M11.5 9.5V128.5M11.5 85.5A34 34 0 0 1 79.5 85.5V128.5'),
  i: letter(23, 'upright', 'upright', 'M11.5 51.5V128.5M11.5 16V16.1'),
  j: letter(42, 'open', 'upright', 'M30.5 51.5V148Q30.5 170.5 11.5 170.5M30.5 16V16.1'),
  k: letter(82, 'upright', 'open', 'M11.5 9.5V128.5M66 51.5L11.5 98M34 79L70.5 128.5'),
  l: letter(39, 'upright', 'open', 'M11.5 9.5V112Q11.5 128.5 27.5 128.5'),
  m: letter(137, 'upright', 'upright', 'M11.5 51.5V128.5M11.5 80A28.5 28.5 0 0 1 68.5 80V128.5M68.5 80A28.5 28.5 0 0 1 125.5 80V128.5'),
  n: letter(91, 'upright', 'upright', 'M11.5 51.5V128.5M11.5 85.5A34 34 0 0 1 79.5 85.5V128.5'),
  o: letter(102, 'bowl', 'bowl', BOWL),
  p: letter(102, 'upright', 'bowl', `${BOWL}M11.5 51.5V170.5`),
  q: letter(102, 'bowl', 'upright', `${BOWL}M90.5 51.5V170.5`),
  r: letter(60, 'upright', 'open', 'M11.5 51.5V128.5M11.5 86Q13 52.5 48.5 51.5'),
  s: letter(
    74,
    'open',
    'open',
    'M61.5 59.5C50.5 50.5 42.5 50.5 37 50.5C15.5 50.5 11.5 58.5 11.5 70.3C11.5 88 62.5 92 62.5 109.8C62.5 121.5 58.5 129.5 37 129.5C29.5 129.5 21.5 129.5 11.5 119.5',
  ),
  t: letter(66, 'open', 'open', 'M29.5 20V108Q29.5 128.5 50 128.5H54M11.5 51.5H52'),
  u: letter(91, 'upright', 'upright', 'M11.5 51.5V94.5A34 34 0 0 0 79.5 94.5M79.5 51.5V128.5'),
  v: letter(98, 'open', 'open', 'M11.5 51.5L49 128.5L86.5 51.5'),
  w: letter(138, 'open', 'open', 'M11.5 51.5L39 128.5L69 60L99 128.5L126.5 51.5'),
  x: letter(86, 'open', 'open', 'M11.5 51.5L74.5 128.5M74.5 51.5L11.5 128.5'),
  y: letter(100, 'open', 'open', 'M11.5 51.5L51 127M88.5 51.5L44 150Q34 170.5 15 170.5'),
  z: letter(80, 'open', 'open', 'M11.5 51.5H68.5L11.5 128.5H68.5'),
  A: letter(118, 'open', 'open', 'M11.5 128.5L31.6 31.8A28 28 0 0 1 86.4 31.8L106.5 128.5', 'M19.5 90H98.5'),
  B: letter(99, 'upright', 'bowl', 'M52 66H11.5V9.5H50A28.25 28.25 0 0 1 50 66H56A31.25 31.25 0 0 1 56 128.5H11.5V66'),
  C: letter(124, 'bowl', 'open', 'M111 24.9A59.5 59.5 0 1 0 111 113.1'),
  D: letter(118, 'upright', 'bowl', 'M11.5 9.5H47A59.5 59.5 0 0 1 47 128.5H11.5Z'),
  E: letter(86, 'upright', 'open', 'M74.5 9.5H11.5V128.5H74.5M11.5 69H66'),
  F: letter(84, 'upright', 'open', 'M72.5 9.5H11.5V128.5M11.5 69H63'),
  G: letter(142, 'bowl', 'bowl', 'M113.1 26.9A59.5 59.5 0 1 0 130.4 72H84'),
  H: letter(110, 'upright', 'upright', 'M11.5 9.5V128.5M98.5 9.5V128.5M11.5 69H98.5'),
  I: letter(23, 'upright', 'upright', 'M11.5 9.5V128.5'),
  J: letter(80, 'open', 'upright', 'M68.5 9.5V94Q68.5 128.5 39 128.5Q18 128.5 11.5 110'),
  K: letter(102, 'upright', 'open', 'M11.5 9.5V128.5M86 9.5L11.5 82M41 54L90.5 128.5'),
  L: letter(82, 'upright', 'open', 'M11.5 9.5V128.5H70.5'),
  M: letter(128, 'upright', 'upright', 'M11.5 128.5V9.5L64 82L116.5 9.5V128.5'),
  N: letter(108, 'upright', 'upright', 'M11.5 128.5V9.5L96.5 128.5V9.5'),
  O: letter(142, 'bowl', 'bowl', ROUND),
  P: letter(96, 'upright', 'bowl', 'M11.5 128.5V9.5H52A32.5 32.5 0 0 1 52 74.5H11.5'),
  Q: letter(142, 'bowl', 'bowl', `${ROUND}M90 90L126 126`),
  R: letter(99, 'upright', 'open', 'M11.5 128.5V9.5H52A32.5 32.5 0 0 1 52 74.5H11.5M50 74.5L87.5 128.5'),
  S: letter(94, 'open', 'open', 'M78 25C70 13.5 58 9.5 47 9.5C25 9.5 13.5 22 13.5 38.5C13.5 73 82.5 62 82.5 97.5C82.5 117 68 128.5 47 128.5C32 128.5 19 122 11.5 109.5'),
  T: letter(105, 'open', 'open', 'M11.5 9.5H93.5M52.5 9.5V128.5'),
  U: letter(112, 'upright', 'upright', 'M11.5 9.5V84A44.5 44.5 0 0 0 100.5 84V9.5'),
  V: letter(116, 'open', 'open', 'M11.5 9.5L58 128.5L104.5 9.5'),
  W: letter(162, 'open', 'open', 'M11.5 9.5L45 128.5L81 32L117 128.5L150.5 9.5'),
  X: letter(100, 'open', 'open', 'M11.5 9.5L88.5 128.5M88.5 9.5L11.5 128.5'),
  Y: letter(107, 'open', 'open', 'M11.5 9.5L53.5 72L95.5 9.5M53.5 72V128.5'),
  Z: letter(97, 'open', 'open', 'M11.5 9.5H85.5L11.5 128.5H85.5'),
}

/** A word in it: each letter with where it starts, and how wide the whole is. */
export function setWord(word: string): { letters: (Letter & { x: number })[]; width: number } {
  let x = 0
  let last: Letter | null = null
  const letters = [...word].map((char) => {
    const drawn = LETTERS[char]
    if (!drawn) throw new Error(`Azeegle’s alphabet (src/components/azeegle/letters.ts) has no “${char}”.`)
    if (last) x += last.width + ROOM[last.right] + ROOM[drawn.left]
    last = drawn
    return { ...drawn, x }
  })
  return { letters, width: x + (letters.at(-1)?.width ?? 0) }
}
