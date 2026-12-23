/**
 * The flag of Azania, drawn from its measures: three wide by two high, the
 * upper half red and the lower half yellow, and on the line between them,
 * in the very middle, an orange sun.
 *
 * The sun, in units where its disc has a radius of 5: the disc; an open
 * ring out to 6, through which the ground shows, red above the horizon and
 * yellow below; and twelve rays from 6 out to 10, one every 30° from
 * straight up, each standing on 30° of the ring, so that neighbours touch
 * at the foot. Point to point it is 59.4% of the flag's height.
 *
 * Plain paths, for the site and for the link-preview cards
 * (src/components/og), which are drawn off the DOM and are given their
 * colours by hand. Decorative: always beside words that say the same.
 */

/** The sun's own box, its centre at 0 0; the upper half alone is the sun on a horizon. */
export const SUN_BOX = { whole: '-10 -10 20 20', risen: '-10 -10 20 10' } as const

const at = (radius: number, degrees: number): string => {
  const angle = (degrees * Math.PI) / 180
  return `${(radius * Math.sin(angle)).toFixed(3)} ${(-radius * Math.cos(angle)).toFixed(3)}`
}

const DISC = 'M5 0A5 5 0 1 1 -5 0A5 5 0 1 1 5 0Z'
const RAYS = Array.from({ length: 12 }, (_, index) => index * 30)
  .map((turn) => `M${at(10, turn)}L${at(6, turn + 15)}A6 6 0 0 0 ${at(6, turn - 15)}Z`)
  .join('')

export function SunShapes({ color = 'var(--color-flag-orange)' }: { color?: string }) {
  return (
    <g fill={color}>
      <path d={DISC} />
      <path className="sun-rays" d={RAYS} />
    </g>
  )
}

/** The flag's sun: whole, or `risen`, the half of it above a horizon, to stand on a line of yellow. */
export function Sun({ risen = false, className }: { risen?: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox={risen ? SUN_BOX.risen : SUN_BOX.whole} xmlns="http://www.w3.org/2000/svg">
      <SunShapes />
    </svg>
  )
}

/** The whole flag for a line of small print, 18 by 12. */
export const FLAG_BOX = { width: 18, height: 12 } as const

/** How much larger than on the flag the sun stands there, so that its ring and its rays still show 12 px high. */
const SMALL_SUN = 0.44

export function FlagShapes({
  red = 'var(--color-flag-red)',
  yellow = 'var(--color-flag-yellow)',
  orange,
}: {
  red?: string
  yellow?: string
  orange?: string
}) {
  return (
    <g>
      <path d="M0 0H18V6H0Z" fill={red} />
      <path d="M0 6H18V12H0Z" fill={yellow} />
      {/* Called for its elements, not mounted: the cards' renderer draws no component inside an SVG. */}
      <g transform={`translate(9 6) scale(${SMALL_SUN})`}>{SunShapes({ color: orange })}</g>
    </g>
  )
}
