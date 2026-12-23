import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { inkVars } from '@/components/underground/inks'
import { contextHref } from '@/lib/site'
import type { Context } from '@/payload-types'

import { HEIGHT, SPARE_WINDOW, WIDTH } from './Townscape'

/**
 * The one window in the town that isn't watching (./Townscape.tsx leaves it
 * out, and this draws it in its place). Its lamp is painted on a blind,
 * and behind the blind is the rebel press (src/components/underground):
 * a link to the first of its papers. The company hasn't noticed, so
 * nothing else on the page may mention it.
 *
 * Laid over the picture, which is decorative and under the words, so that
 * it can be reached: `className` is the picture's own place.
 */

/** The drawing's side, in the scene's units, with the window (26 by 13) in the middle of it. */
const SIDE = 40

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`

export function Nobody({ className, context }: { className?: string; context: Context }) {
  const { x, y } = SPARE_WINDOW
  return (
    <div
      className={cn('pointer-events-none', className)}
      style={{ ...inkVars(context), aspectRatio: `${WIDTH} / ${HEIGHT}` }}
    >
      {/* Its box follows the picture's size; the ::before is what a finger gets, never under 44px. */}
      <Link
        aria-label="A window with nobody at it"
        className="az-nobody pointer-events-auto absolute rounded-full [-webkit-tap-highlight-color:transparent] before:absolute before:left-1/2 before:top-1/2 before:size-[max(100%,2.75rem)] before:-translate-x-1/2 before:-translate-y-1/2 focus-visible:outline-white"
        href={contextHref(context)}
        prefetch={false}
        style={{
          left: percent(x - SIDE / 2, WIDTH),
          top: percent(y - 6.5 - SIDE / 2, HEIGHT),
          width: percent(SIDE, WIDTH),
        }}
      >
        <svg
          aria-hidden="true"
          className="block h-auto w-full overflow-visible"
          viewBox={`${-SIDE / 2} ${-6.5 - SIDE / 2} ${SIDE} ${SIDE}`}
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* The pane, and below it the wall the sheet comes out over. */}
            <clipPath id="az-sill">
              <path d="M-13 0A13 13 0 0 1 13 0V20H-13Z" />
            </clipPath>
          </defs>
          <g clipPath="url(#az-sill)">
            <path className="fill-aniline-500" d="M-13 0A13 13 0 0 1 13 0Z" />
            <g className="az-slip">
              <g transform="rotate(5 4 0)">
                <path className="fill-stock-canary" d="M-2 -6H9V11H-2Z" />
                <path className="fill-(--accent)" d="M0 1H7V6H0Z" />
                <path className="fill-aniline-700" d="M0 -3H7V-1H0ZM0 7.5H5V8.8H0Z" />
              </g>
            </g>
          </g>
          {/* The blind, in the same pane as every other window's (./Townscape.tsx). */}
          <g clipPath="url(#az-pane)">
            <g className="az-blind">
              <path className="fill-azeegle-ink" d="M-13 -14H13V0H-13Z" />
              <circle className="fill-azeegle-lamp" clipPath="url(#az-pane)" r="6.5" />
            </g>
          </g>
        </svg>
      </Link>
    </div>
  )
}
