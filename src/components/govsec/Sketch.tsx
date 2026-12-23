'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { Report } from '@/govsec/report'
import { spoken } from '@/maps/data'
import type { Point } from '@/maps/geo'

import { apart, landmarksOf } from './places'

/**
 * A sketch of the country, for the files on /govsec, which have no map
 * under them: north is up, and the towns are those the report knows. It
 * fits whatever it's given, drawn in shares of its own width, so that the
 * server can draw it as well as the browser and nothing has to be measured.
 */

const RATIO = 1.6
/** The widths the towns' names are fitted for: a phone's, and a page's. */
const WIDTHS = [330, 660]
const CLOSE = 1400

export type Line = { key: string; from: Point; to: Point; kind: 'way' | 'jump'; width?: number; state?: 'done' | 'on' | 'later' }
/** What stands on the sketch, and how wide (px), for the towns' names to keep clear of. */
export type Mark = { at: Point; size: number }
export type Placed = (at: Point) => CSSProperties

function frameOf(fit: Point[]) {
  const [xs, zs] = [fit.map(([x]) => x), fit.map(([, z]) => z)]
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const width = Math.max(900, (maxX - minX) * 1.3, (maxZ - minZ) * 1.35 * RATIO)
  return { width, x: (minX + maxX) / 2 - width / 2, z: (minZ + maxZ) / 2 - width / RATIO / 2 }
}

/** The towns to name, nearest to what's drawn first, wherever a name doesn't run into another; `wide`, only where there's the room. */
function labelsOf(report: Report, frame: ReturnType<typeof frameOf>, fit: Point[], marks: Mark[]) {
  const inside = landmarksOf(report)
    .map((one) => ({ ...one, x: (one.at[0] - frame.x) / frame.width, y: ((one.at[1] - frame.z) / frame.width) * RATIO, far: Math.min(...fit.map((at) => apart(at, one.at))) }))
    .filter(({ x, y }) => x > 0.01 && x < 0.99 && y > 0.03 && y < 0.93)
    .sort((a, b) => a.far - b.far)
    .slice(0, 60)
  const taken: { width: number; x: number; y: number; right: number }[] = []
  const spots = WIDTHS.map((width) => marks.map(({ at, size }) => ({ x: ((at[0] - frame.x) / frame.width) * width, y: ((at[1] - frame.z) / frame.width) * width, r: size / 2 })))
  return inside.map((one) => {
    const left = one.x > 0.6
    // Clear of the mark that stands on the town itself, if one does, and of any other.
    const off = WIDTHS.map((width, i) => Math.max(8, ...spots[i].map(({ x, y, r }) => (Math.hypot(x - one.x * width, y - (one.y * width) / RATIO) < r ? r + 5 + Math.abs(x - one.x * width) : 0))))
    const fits = WIDTHS.map((width, i) => {
      const length = spoken(one.name).length * 7.2
      const from = one.x * width + (left ? -off[i] - length : off[i])
      const box = { width, x: from, right: from + length, y: (one.y * width) / RATIO }
      if (box.x < 2 || box.right > width - 2 || taken.some((other) => other.width === width && box.x < other.right && other.x < box.right && Math.abs(box.y - other.y) < 17)) return false
      if (spots[i].some(({ x, y, r }) => x + r > box.x && x - r < box.right && Math.abs(y - box.y) < r + 5)) return false
      taken.push(box)
      return true
    })
    return { ...one, left, off: Math.max(...off), named: fits[0] ? ('all' as const) : fits[1] ? ('wide' as const) : null }
  })
}

const barOf = (width: number) => [10_000, 5000, 2000, 1000, 500, 200].find((blocks) => blocks <= width * 0.3) ?? 100

export function Sketch({ report, fit, focus, lines, marks = [], className, children }: {
  report: Report
  /** What has to be in it. */
  fit: Point[]
  /** What it can be drawn close about, if it's drawn from far. */
  focus?: Point | null
  lines: Line[]
  marks?: Mark[]
  className?: string
  children: (at: Placed) => ReactNode
}) {
  const [close, setClose] = useState(false)
  if (!fit.length) return null
  const all = frameOf(fit)
  const far = all.width > CLOSE * 2 && focus
  const frame = close && far ? { width: CLOSE, x: focus[0] - CLOSE / 2, z: focus[1] - CLOSE / RATIO / 2 } : all
  const share = ([x, z]: Point) => [((x - frame.x) / frame.width) * 100, ((z - frame.z) / frame.width) * 100]
  const placed: Placed = (at) => {
    const [x, y] = share(at)
    return { left: `${x.toFixed(2)}%`, top: `${(y * RATIO).toFixed(2)}%` }
  }
  const bar = barOf(frame.width)
  return (
    <div className={cn('gs-sketch', className)}>
      <div className="gs-sketch-ground" style={{ aspectRatio: RATIO }}>
        <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 100 ${100 / RATIO}`}>
          {lines.map(({ key, from, to, kind, width = 2, state }) => {
            const [[x1, y1], [x2, y2]] = [share(from), share(to)]
            return <path d={`M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`} data-kind={kind} data-state={state} key={key} strokeWidth={width} />
          })}
        </svg>
        <div aria-hidden="true">
          {labelsOf(report, frame, close && far ? [focus] : fit, marks).map(({ name, at, left, off, named }) => (
            <span className="gs-sketch-town" data-left={left ? '' : undefined} key={name} style={{ ...placed(at), ['--gs-off' as string]: `${off.toFixed(0)}px` }}>
              <i />
              {named ? <span data-wide={named === 'wide' ? '' : undefined}>{spoken(name)}</span> : null}
            </span>
          ))}
        </div>
        {children(placed)}
        <span className="gs-sketch-bar" style={{ width: `${(bar / frame.width) * 100}%` }}>
          <span>{bar.toLocaleString('en-GB')} blocks</span>
        </span>
        {far ? (
          <button aria-pressed={close} className="gs-sketch-zoom" onClick={() => setClose(!close)} type="button">
            {close ? 'See it all' : 'Look closer'}
          </button>
        ) : null}
      </div>
    </div>
  )
}
