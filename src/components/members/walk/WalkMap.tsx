'use client'

import { useMemo, useState } from 'react'

import { minecraftHeadUrl } from '@/components/site/format'
import { blockToPixel, pixelToBlock, TILE_SIZE, type Point } from '@/maps/geo'
import { isBedrockName } from '@/maps/players'
import { dynmapTileUrl, MAPS, voidRows } from '@/maps/source'
import { WALK_NEAR } from '@/maps/walk'

/**
 * The ground between a player and the spot they're walking to, as the
 * Rulercraft map draws it: north up, their head where the feed has them,
 * the steps they've made behind them, and the spot as a claim's corner of
 * light. The frame holds still while they walk, as a paper map would, and
 * is only drawn again when they leave it or the spot changes. A picture
 * alone: the words beside it (./Walk.tsx) say the same.
 */

type Frame = { x: number; z: number; size: number }

/** The least ground shown, in blocks from top to bottom. */
const LEAST = 64
/** How much wider than its height the ground is laid: the frame is square, and whatever is beside it shows the rest. */
const WIDE = 2.6

/** A frame holding all of these with room about them. */
function frameOf(points: Point[]): Frame {
  const xs = points.map(([x]) => x)
  const zs = points.map(([, z]) => z)
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
  const size = Math.max(LEAST, Math.ceil(span * 1.55))
  return {
    x: Math.round((Math.min(...xs) + Math.max(...xs) - size) / 2),
    z: Math.round((Math.min(...zs) + Math.max(...zs) - size) / 2),
    size,
  }
}

const holds = ({ x, z, size }: Frame, [px, pz]: Point): boolean => {
  const edge = size * 0.07
  return px >= x + edge && px <= x + size - edge && pz >= z + edge && pz <= z + size - edge
}

function tilesOf({ x, z, size }: Frame) {
  const level = Math.min(MAPS.flat.maxLevel, Math.max(0, Math.round(Math.log2(size / 200))))
  const west = x - (size * (WIDE - 1)) / 2
  const from = blockToPixel(west, z, level)
  const to = blockToPixel(west + size * WIDE, z + size, level)
  const side = pixelToBlock(TILE_SIZE, 0, level).x
  const tiles: { href: string; x: number; z: number; side: number }[] = []
  for (let row = Math.floor(from.py / TILE_SIZE); row * TILE_SIZE < to.py; row++) {
    const drawn = voidRows(level, row)
    if (drawn.from >= drawn.to) continue
    for (let column = Math.floor(from.px / TILE_SIZE); column * TILE_SIZE < to.px; column++) {
      const corner = pixelToBlock(column * TILE_SIZE, row * TILE_SIZE, level)
      tiles.push({ href: dynmapTileUrl('flat', level, column, row), x: corner.x - x, z: corner.z - z, side })
    }
  }
  return tiles
}

type Props = {
  player: string
  /** Where they are; null before the feed has said. */
  at: Point | null
  spot: Point
  /** Where they've been on this walk, oldest first. */
  trail: Point[]
  /** The feed doesn't have them just now: `at` is where they were. */
  lost: boolean
  /** On the spot, and being looked at. */
  still: boolean
}

export function WalkMap({ player, at, spot, trail, lost, still }: Props) {
  const key = spot.join()
  const [kept, setKept] = useState<{ key: string; frame: Frame } | null>(null)
  // Drawn again when the spot is another, when they walk out of it, or once it's far too wide for what's left.
  const wanted = frameOf(at ? [at, spot] : [spot])
  const stale = !kept || kept.key !== key || (at !== null && (!holds(kept.frame, at) || kept.frame.size > wanted.size * 2.6))
  if (stale) setKept({ key, frame: wanted })
  const frame = stale ? wanted : kept.frame
  const tiles = useMemo(() => tilesOf(frame), [frame])

  const { size } = frame
  const inFrame = ([x, z]: Point): Point => [x + 0.5 - frame.x, z + 0.5 - frame.z]
  const [sx, sz] = inFrame(spot)
  const me = at ? inFrame(at) : null
  const head = size * 0.105
  const line = size / 170

  return (
    <div aria-hidden="true" className="walk-ground absolute inset-0 overflow-hidden bg-sea-200">
      {/* A new frame is a new picture, so nothing glides from one to the other. */}
      <svg key={`${frame.x},${frame.z},${size}`} className="size-full overflow-visible" viewBox={`0 0 ${size} ${size}`}>
        {tiles.map((tile) => (
          <image
            key={tile.href}
            height={tile.side * 1.004}
            href={tile.href}
            preserveAspectRatio="none"
            style={{ imageRendering: 'pixelated' }}
            width={tile.side * 1.004}
            x={tile.x}
            y={tile.z}
          />
        ))}

        {trail.length > 1 ? (
          <polyline
            fill="none"
            points={trail.map((point) => inFrame(point).join()).join(' ')}
            stroke="var(--color-sand-50)"
            strokeDasharray={`0 ${line * 3}`}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.85}
            strokeWidth={line * 1.6}
          />
        ) : null}
        {me && !still ? (
          <line stroke="var(--color-saffron-300)" strokeDasharray={`${line * 3} ${line * 3}`} strokeWidth={line * 1.2} x1={me[0]} x2={sx} y1={me[1]} y2={sz} />
        ) : null}

        {/* The spot: the ground that counts as there, at its true size, and rings going out from it. */}
        <g transform={`translate(${sx} ${sz})`}>
          {still ? null : <circle className="walk-ring" fill="none" r={WALK_NEAR} stroke="var(--color-saffron-300)" strokeWidth={line * 1.4} />}
          <circle fill="var(--color-saffron-400)" fillOpacity={0.4} r={WALK_NEAR} stroke="var(--color-sea-950)" strokeOpacity={0.6} strokeWidth={line * 3.4} />
          <circle fill="none" r={WALK_NEAR} stroke="var(--color-saffron-200)" strokeWidth={line * 1.6} />
          <path
            d="M0 0V-9.5M0 -9.5H6.5L4.7 -7.3L6.5 -5.1H0"
            fill="var(--color-coral-600)"
            stroke="var(--color-sand-50)"
            strokeLinejoin="round"
            strokeWidth={0.9}
            transform={`scale(${size / 100})`}
          />
        </g>

        {me ? (
          <g className="walk-head" opacity={lost ? 0.5 : 1} style={{ transform: `translate(${me[0]}px, ${me[1]}px)` }}>
            <rect
              fill={isBedrockName(player) ? 'var(--color-sea-800)' : 'var(--color-sand-100)'}
              height={head}
              stroke="var(--color-sand-50)"
              strokeWidth={line * 2.4}
              width={head}
              x={-head / 2}
              y={-head / 2}
            />
            {isBedrockName(player) ? (
              <text dominantBaseline="central" fill="var(--color-sand-50)" fontFamily="var(--font-mark)" fontSize={head * 0.6} textAnchor="middle">
                {player.charAt(1).toUpperCase()}
              </text>
            ) : (
              <image height={head} href={minecraftHeadUrl(player)} style={{ imageRendering: 'pixelated' }} width={head} x={-head / 2} y={-head / 2} />
            )}
          </g>
        ) : null}
      </svg>
      <span className="absolute right-3 top-3 flex flex-col items-center bg-sea-950/80 px-2 pb-1 pt-1.5 text-[11px] font-semibold leading-none text-sand-50">
        <svg className="mb-0.5 size-3" fill="currentColor" viewBox="0 0 12 12">
          <path d="M6 0l5 12-5-3.4L1 12z" />
        </svg>
        N
      </span>
    </div>
  )
}
