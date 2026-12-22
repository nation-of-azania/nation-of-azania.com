import type { CSSProperties } from 'react'

const TILTS = [-0.9, 0.6, -0.4, 1, -1.2, 0.3, 0.8]
const PINS = [50, 44, 57, 47, 53]
/** How far the next piece hangs over the foot of this one. Papers keep a wider margin than this, so no words are covered. */
const OVERS = [-6, 10, -10, 4, 14]

/**
 * How a piece hangs: its tilt, where its pin went in, and whether the next
 * one overlaps it. Taken from the article's id, so it hangs the same way on
 * every visit and nothing on the board moves when something is added.
 */
export const lay = (id: number): CSSProperties =>
  ({
    '--tilt': `${TILTS[id % TILTS.length]}deg`,
    '--pin': `${PINS[id % PINS.length]}%`,
  }) as CSSProperties

export const overlap = (id: number): CSSProperties =>
  ({ '--over': `${OVERS[(id * 3) % OVERS.length]}px` }) as CSSProperties

/** Which of a small ad's tabs have been torn off: one or two of them. */
export const tornOff = (id: number, tabs: number): Set<number> =>
  new Set([(id * 5) % tabs, (id * 3 + 2) % tabs])
