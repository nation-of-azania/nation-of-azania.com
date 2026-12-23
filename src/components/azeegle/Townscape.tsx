import type { CSSProperties } from 'react'

import { cn } from '@/blocks/components/shared'

import { SymbolShapes } from './Wordmark'

/**
 * The town Azeegle keeps, along the foot of its front page's sky: high
 * inland, with the flat-topped mountains behind it, the sun over them, and
 * the new river past its door. Over it all stands the company's first
 * lamp, which is its own A (./mark.ts). Every window is the eye of the
 * name's "e", a half dome with a half sun on its sill. Nobody has remarked
 * on it.
 *
 * 1440 by 470; the houses stand at 400. What a phone shows is 558 to 1219
 * across (./Front.tsx), so that is where the sun, the lamp and the river
 * between them are. Decorative.
 */

export const WIDTH = 1440
export const HEIGHT = 470
/** Where the houses stand. */
const GROUND = 400

type House = {
  x: number
  w: number
  h: number
  wall: string
  /** A dome, a gable, or flat with a parapet. */
  roof: 'dome' | 'gable' | 'flat'
  roofFill?: string
  /** Rows of windows from the top, each a count; how far down the wall they start and how far apart they are. */
  floors: number[]
  from: number
  door?: boolean
}

const WHITE = 'fill-white'
const SAND = 'fill-sand-100'
const CORAL = 'fill-coral-400'
const PEACH = 'fill-coral-300'
const LAMP = 'fill-azeegle-lamp'
const SHOAL = 'fill-azeegle-shoal'
const SEA = 'fill-azeegle-sea'
/** The mountains: a day's walk of the same sky in front of them. */
const FAR = 'fill-[color-mix(in_srgb,var(--color-azeegle-shoal)_34%,var(--color-azeegle-sky))]'

/** Left to right along the bank; those further back first. */
const BACK: House[] = [
  { x: 104, w: 84, h: 182, wall: SHOAL, roof: 'dome', floors: [1], from: 24 },
  { x: 318, w: 84, h: 196, wall: SEA, roof: 'flat', floors: [2, 2, 2], from: 30 },
  { x: 536, w: 92, h: 214, wall: PEACH, roof: 'gable', roofFill: CORAL, floors: [2, 2], from: 34 },
  { x: 706, w: 78, h: 182, wall: SHOAL, roof: 'dome', floors: [1], from: 26 },
]

const FRONT: House[] = [
  { x: 24, w: 104, h: 104, wall: SAND, roof: 'gable', roofFill: CORAL, floors: [2], from: 26, door: true },
  { x: 160, w: 128, h: 132, wall: WHITE, roof: 'flat', floors: [3], from: 30, door: true },
  { x: 288, w: 74, h: 92, wall: LAMP, roof: 'dome', floors: [2], from: 40 },
  { x: 392, w: 122, h: 146, wall: WHITE, roof: 'dome', floors: [2], from: 62, door: true },
  { x: 514, w: 92, h: 98, wall: CORAL, roof: 'flat', floors: [2], from: 28 },
  { x: 628, w: 112, h: 124, wall: SAND, roof: 'gable', roofFill: SEA, floors: [2], from: 26, door: true },
  { x: 760, w: 92, h: 108, wall: WHITE, roof: 'dome', floors: [2], from: 52 },
]

/** Where a house's window stands: its floor from the top, and its place in the row. */
const windowAt = ({ x, w, h, floors, from }: House, floor: number, index: number) => ({
  x: x + w / 2 + (index - (floors[floor] - 1) / 2) * 36,
  y: GROUND - h + from + 14 + floor * 42,
})

/**
 * The house whose one window can be left to ./Nobody.tsx: alone on its
 * wall, with room around it for a finger, and in the picture on a phone.
 */
const SPARE = BACK[3]
export const SPARE_WINDOW = windowAt(SPARE, 0, 0)

/** A window: the eye of the "e". Its lamp knows where in the scene it stands (azeegle.css). */
function Window({ x, y }: { x: number; y: number }) {
  const place = { '--x': (x / WIDTH).toFixed(3), '--y': (y / HEIGHT).toFixed(3) } as CSSProperties
  return (
    <g transform={`translate(${x} ${y})`}>
      <path className="fill-azeegle-ink" d="M-13 0A13 13 0 0 1 13 0Z" />
      <g clipPath="url(#az-pane)">
        <circle className="az-lamp fill-azeegle-lamp" r="6.5" style={place} />
      </g>
    </g>
  )
}

function Building({ house }: { house: House }) {
  const { x, w, h, wall, roof, roofFill, floors, door } = house
  const top = GROUND - h
  const r = w / 2
  return (
    <g>
      {roof === 'dome' ? (
        <path className={wall} d={`M${x} ${GROUND}V${top + r}A${r} ${r} 0 0 1 ${x + w} ${top + r}V${GROUND}Z`} />
      ) : (
        <>
          <path className={wall} d={`M${x} ${GROUND}V${top}H${x + w}V${GROUND}Z`} />
          {roof === 'gable' ? (
            <path className={roofFill} d={`M${x - 8} ${top + 1}L${x + r} ${top - r * 0.62}L${x + w + 8} ${top + 1}Z`} />
          ) : (
            <path className={wall} d={`M${x - 5} ${top}h${w + 10}v-9h-${w + 10}Z`} />
          )}
        </>
      )}
      {floors.flatMap((count, floor) =>
        Array.from({ length: count }, (_, index) => (
          <Window key={`${floor}-${index}`} {...windowAt(house, floor, index)} />
        )),
      )}
      {door ? (
        <path className="fill-azeegle-ink" d={`M${x + r - 11} ${GROUND}v-20a11 11 0 0 1 22 0v20Z`} />
      ) : null}
    </g>
  )
}

/** An aloe in flower, its foot at (x, y). */
function Aloe({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path className="fill-coral-400" d="M-3 -24L0 -50L3 -24ZM-12 -20L-14 -42L-6 -22ZM12 -20L14 -42L6 -22Z" />
      <path
        className="fill-azeegle-deep"
        d="M-4 0V-10Q-18 -8 -24 -20Q-14 -16 -8 -16Q-16 -20 -17 -31Q-8 -26 -4 -18L0 -34L4 -18Q8 -26 17 -31Q16 -20 8 -16Q14 -16 24 -20Q18 -8 4 -10V0Z"
      />
    </g>
  )
}

/** `spare` leaves one window out, for whoever draws it instead. */
export function Townscape({ className, spare }: { className?: string; spare?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={cn('overflow-visible', className)}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <clipPath id="az-pane">
          <path d="M-13 0A13 13 0 0 1 13 0Z" />
        </clipPath>
        <linearGradient gradientUnits="userSpaceOnUse" id="az-beam-west" x1="1124" x2="60" y1="0" y2="0">
          <stop className="[stop-color:var(--color-azeegle-glow)]" />
          <stop className="[stop-color:white] [stop-opacity:0.55]" offset="0.5" />
          <stop className="[stop-color:white] [stop-opacity:0]" offset="1" />
        </linearGradient>
        <linearGradient gradientUnits="userSpaceOnUse" id="az-beam-east" x1="1124" x2="1620" y1="0" y2="0">
          <stop className="[stop-color:var(--color-azeegle-glow)]" />
          <stop className="[stop-color:white] [stop-opacity:0.55]" offset="0.5" />
          <stop className="[stop-color:white] [stop-opacity:0]" offset="1" />
        </linearGradient>
      </defs>

      {/* The light, over the town and out over the country, at noon: from the lamp room, past the edges of the picture. */}
      <g className="az-beam">
        <path d="M1124 136L0 -400V70L1124 166Z" fill="url(#az-beam-west)" />
        <path d="M1124 136L2100 -200V330L1124 166Z" fill="url(#az-beam-east)" />
      </g>

      {/* The sun, over the gap in the mountains that the river comes through. */}
      <circle className="fill-azeegle-glow" cx="908" cy="270" r="100" />
      <circle className="fill-azeegle-lamp" cx="908" cy="270" r="72" />
      <path
        className={FAR}
        d="M0 420V338L52 332L74 300H214L236 330L300 344L332 318L342 296H500L516 322L590 346H676L700 326L712 306H822L840 336L870 346H1000L1026 336L1046 314H1142L1160 338L1216 348L1240 316L1250 290H1392L1406 314L1440 330V420Z"
      />

      {/* The grassland, far and near. */}
      <path className="fill-saffron-200" d={`M0 ${HEIGHT}V376Q180 366 420 372T926 374T1440 368V${HEIGHT}Z`} />
      <path className="fill-saffron-300" d={`M0 ${HEIGHT}V${GROUND}H900Q1180 392 1440 404V${HEIGHT}Z`} />

      {BACK.map((house) => (
        <Building house={spare && house === SPARE ? { ...house, floors: [] } : house} key={house.x} />
      ))}
      {FRONT.map((house) => (
        <Building house={house} key={house.x} />
      ))}

      {/* The new river: out of the mountains, past the town, and as far on as it has been dug. */}
      <path
        className="fill-azeegle-sea"
        d={`M898 372C898 381 926 383 926 391C926 400 876 399 868 ${GROUND + 12}H0V${HEIGHT}H590C586 456 650 450 750 449H1226V441H1244V433H1262V425H1040C990 425 954 422 954 411C954 401 974 400 974 390C974 379 922 381 912 372Z`}
      />
      {/* The wall the town put along it. */}
      <path className="fill-sand-200" d={`M0 ${GROUND}H868V${GROUND + 12}H0Z`} />

      {/* The hill, and the lamp on it. */}
      <path className="fill-saffron-500" d={`M966 ${GROUND + 14}L998 ${GROUND - 31}Q1003 ${GROUND - 38} 1014 ${GROUND - 38}H1234Q1245 ${GROUND - 38} 1250 ${GROUND - 31}L1282 ${GROUND + 14}Z`} />
      <g className="text-azeegle-sea" transform="translate(954.4 40) scale(5.3)">
        <SymbolShapes />
      </g>

      {/* The company's digger at the end of it, and somebody in the cab. */}
      <g transform="translate(1370 431) scale(0.92)">
        <path className="fill-saffron-500" d="M38 8Q58 -30 80 -20T130 8Z" />
        <path className="fill-white" d="M-20 -30V-64Q-20 -72 -12 -72H24V-30Z" />
        <path className="fill-coral-400" d="M-20 -40H50Q60 -40 60 -30V-10H-20Z" />
        <path className="stroke-coral-400" d="M-10 -28L-52 -84L-84 -44" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="11" />
        <path className="fill-azeegle-ink" d="M-100 -46H-70V-32A15 15 0 0 1 -100 -32Z" />
        <rect className="fill-azeegle-ink" height="20" rx="10" width="92" x="-28" y="-12" />
      </g>
      <Window x={1372} y={386} />

      <Aloe x={1010} y={468} />
      <Aloe x={1190} y={470} size={0.8} />

      {/* The current. */}
      <g className="stroke-white/35" fill="none" strokeLinecap="round" strokeWidth="4">
        <path d="M60 438H170M210 438H236M330 452H470M540 434H640M690 434H706M120 458H190M860 437H980M1030 437H1052" />
      </g>
    </svg>
  )
}
