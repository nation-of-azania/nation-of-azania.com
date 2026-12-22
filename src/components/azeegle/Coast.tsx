import type { CSSProperties } from 'react'

import { cn } from '@/blocks/components/shared'

import { SymbolShapes } from './Wordmark'

/**
 * The coast Azeegle keeps, along the foot of its front page's sky: the
 * town, the sun on the water, and the light on Founders' Point, which is
 * the company's own A (./mark.ts). Every window is the eye of the name's
 * "e", a half dome with a half sun on its sill. Nobody has remarked on it.
 *
 * 1440 by 470, the quay and the horizon at 400. Decorative.
 */

export const WIDTH = 1440
export const HEIGHT = 470
const QUAY = 400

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

/** Left to right along the quay; those further back first. */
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
  y: QUAY - h + from + 14 + floor * 42,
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
  const top = QUAY - h
  const r = w / 2
  return (
    <g>
      {roof === 'dome' ? (
        <path className={wall} d={`M${x} ${QUAY}V${top + r}A${r} ${r} 0 0 1 ${x + w} ${top + r}V${QUAY}Z`} />
      ) : (
        <>
          <path className={wall} d={`M${x} ${QUAY}V${top}H${x + w}V${QUAY}Z`} />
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
        <path className="fill-azeegle-ink" d={`M${x + r - 11} ${QUAY}v-20a11 11 0 0 1 22 0v20Z`} />
      ) : null}
    </g>
  )
}

/** A line of the crest's barry-wavy sea: `n` waves of 48 from x. */
const waves = (x: number, y: number, n: number) => `M${x} ${y}q12 -9 24 0t24 0${'t24 0t24 0'.repeat(n - 1)}`

/** `spare` leaves one window out, for whoever draws it instead. */
export function Coast({ className, spare }: { className?: string; spare?: boolean }) {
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

      {/* The light, over the town and out to sea: from the lamp room, past the edges of the picture. */}
      <g className="az-beam">
        <path d="M1124 136L0 -400V70L1124 166Z" fill="url(#az-beam-west)" />
        <path d="M1124 136L2100 -200V330L1124 166Z" fill="url(#az-beam-east)" />
      </g>

      {/* The sun, half up on the water between the town and the point. */}
      <path className="fill-azeegle-lamp" d={`M876 ${QUAY}a76 76 0 0 1 152 0Z`} />

      {BACK.map((house) => (
        <Building house={spare && house === SPARE ? { ...house, floors: [] } : house} key={house.x} />
      ))}
      {FRONT.map((house) => (
        <Building house={house} key={house.x} />
      ))}

      {/* The sea, the quay's wall, and the point. */}
      <path className="fill-azeegle-sea" d={`M0 ${QUAY}H${WIDTH}V${HEIGHT}H0Z`} />
      <path className="fill-sand-200" d={`M0 ${QUAY}H868V${QUAY + 12}H0Z`} />
      <path className="fill-azeegle-deep" d={`M1006 ${QUAY + 14}L1048 ${QUAY - 30}Q1056 ${QUAY - 38} 1068 ${QUAY - 38}H1184Q1196 ${QUAY - 38} 1204 ${QUAY - 30}L1250 ${QUAY + 14}Z`} />
      <g className="text-azeegle-sea" transform="translate(954.4 40) scale(5.3)">
        <SymbolShapes />
      </g>

      {/* A boat, homeward. */}
      <g transform="translate(24 6)">
        <path className="fill-white" d="M1296 392V318Q1346 346 1350 392Z" />
        <path className="fill-coral-400" d="M1288 392V336Q1258 362 1254 392Z" />
        <path className="fill-azeegle-ink" d="M1240 398H1366Q1356 420 1334 420H1272Q1250 420 1240 398Z" />
      </g>

      <g
        className="stroke-white/35"
        fill="none"
        strokeLinecap="round"
        strokeWidth="4"
      >
        <path d={waves(60, 438, 4)} />
        <path d={waves(420, 450, 3)} />
        <path d={waves(700, 434, 3)} />
        <path d={waves(1070, 448, 3)} />
      </g>
    </svg>
  )
}
