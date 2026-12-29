'use client'

import { useId } from 'react'

import { ROAD_STYLES } from '@/maps/palette'
import type { RoadKind } from '@/maps/registry'
import type { Point } from '@/maps/geo'
import { tidyStretches, type Stretch } from '@/maps/works'

/**
 * A road under construction (src/maps/works.ts), in words and as a small
 * picture, for its page (panels/RoadPanel.tsx) and its editor
 * (editor/WorksEditor.tsx): the course unrolled, start to end, the
 * stretches that are done filled in the road's own colour on a dashed
 * track, as the map draws them along the ground.
 */

/** How a kind of road says what's done of it: a waterway has water, or is still dry; anything else is built. */
export function worksWords(kind: RoadKind) {
  const water = kind === 'canal'
  return {
    water,
    /** After a share or a length: "89% has water", "83 blocks still dry". */
    done: water ? 'has water' : 'built',
    open: water ? 'still dry' : 'still to build',
    /** Said of one open stretch, pressed to close it. */
    close: water ? 'Has water now' : 'Built now',
    /** Once nothing is open. */
    all: water ? 'All of it has water now.' : 'All of it is built now.',
    none: water ? 'No water in it yet' : 'Nothing built yet',
    /** What a drag along it marks. */
    mark: water ? 'what has water' : 'what’s built',
    it: water ? 'the water' : 'the built road',
    /** After a length, where how far it goes isn't decided: "265 blocks with water so far". */
    soFar: water ? 'with water so far' : 'built so far',
  }
}

/** Which way a course runs, as its two ends are called: west to east, north to south. */
export function endsOf(course: Point[]): [string, string] {
  const [ax, az] = course[0]
  const [bx, bz] = course[course.length - 1]
  if (Math.abs(bx - ax) >= Math.abs(bz - az)) return bx >= ax ? ['West', 'East'] : ['East', 'West']
  return bz >= az ? ['North', 'South'] : ['South', 'North']
}

export const blocksOf = (n: number) => Math.round(n).toLocaleString('en-GB')

/** The open stretches that are gaps to close: all of them, but not the one at the far end of a road whose length isn't decided. */
export const gapsOf = (open: readonly Stretch[], length: number, openEnded: boolean): Stretch[] =>
  open.filter(([, to]) => !(openEnded && length - to < 1))

/**
 * How far it is, as a figure and the words after it: the share that's
 * done, of a road whose length is known; the blocks that are there so far,
 * of one that goes on nobody knows how far, which has no share and nothing
 * left.
 */
export function WorksFigure({ kind, done, length, percent, openEnded, size = 'text-[2.5rem]' }: { kind: RoadKind; done: number; length: number; percent: number; openEnded: boolean; size?: string }) {
  const words = worksWords(kind)
  return (
    <p className="flex items-baseline gap-x-2">
      <span className={`font-display leading-none text-sea-950 tabular-nums ${size}`}>{openEnded ? blocksOf(done) : `${percent}%`}</span>
      <span className="text-[15px] text-ink-700">{openEnded ? `blocks ${words.soFar}` : words.done}</span>
      {openEnded ? null : (
        <span className="ml-auto text-right font-mono text-[12px] text-ink-500 tabular-nums">
          {blocksOf(done)} of {blocksOf(length)} blocks
        </span>
      )}
    </p>
  )
}

/** The picture's band, and the room about it, in px. */
export const BAND = { height: 12, pad: 10 }

/** The colours a kind's band is drawn in on the panel's sand: its fill, edged in its casing where the fill is pale. */
export const bandPaint = (kind: RoadKind) => {
  const style = ROAD_STYLES[kind]
  return { fill: style.fill, stroke: style.casing ?? style.fill }
}

/**
 * The track and what's done on it, as SVG to set in a frame `width` wide
 * about the line `mid`: no frame of its own, so the editor's ribbon can
 * lay its grips over the same drawing.
 */
export function WorksBands({
  built,
  length,
  width,
  mid,
  kind,
  openEnded = false,
}: {
  built: readonly Stretch[]
  length: number
  width: number
  mid: number
  kind: RoadKind
  /** How far it goes isn't decided: the track runs out towards its far end, where that's still open, instead of closing there. */
  openEnded?: boolean
}) {
  const id = useId()
  const scale = (width - 2 * BAND.pad) / Math.max(1, length)
  const x = (s: number) => BAND.pad + Math.max(0, Math.min(length, s)) * scale
  const paint = bandPaint(kind)
  const top = mid - BAND.height / 2
  const stretches = tidyStretches(built, length)
  // Where the last of what's done ends: from there on the track fades, if it isn't done to the very end.
  const reached = stretches[stretches.length - 1]?.[1] ?? 0
  const fades = openEnded && length - reached >= 1
  return (
    <>
      {fades ? (
        <defs>
          <linearGradient gradientUnits="userSpaceOnUse" id={`${id}-fade`} x1={x(reached)} x2={width - BAND.pad} y1={0} y2={0}>
            <stop offset={0} stopColor="#fff" />
            <stop offset={1} stopColor="#fff" stopOpacity={0} />
          </linearGradient>
          <mask id={`${id}-mask`} maskUnits="userSpaceOnUse">
            <rect fill={`url(#${id}-fade)`} height={BAND.height + 4} width={width} x={0} y={top - 2} />
          </mask>
        </defs>
      ) : null}
      {/* The whole course, as planned. */}
      <rect
        fill="currentColor"
        fillOpacity={0.05}
        height={BAND.height}
        mask={fades ? `url(#${id}-mask)` : undefined}
        rx={2}
        stroke="currentColor"
        strokeDasharray="3 3"
        strokeOpacity={0.5}
        width={width - 2 * BAND.pad}
        x={BAND.pad}
        y={top}
      />
      {stretches.map(([from, to]) => (
        <rect fill={paint.fill} height={BAND.height} key={from} rx={2} stroke={paint.stroke} width={Math.max(2, x(to) - x(from))} x={x(from)} y={top} />
      ))}
    </>
  )
}
