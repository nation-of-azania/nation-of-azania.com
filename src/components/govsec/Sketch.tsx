'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { Report } from '@/govsec/report'
import { spoken } from '@/maps/data'
import { TILE_SIZE, type Point } from '@/maps/geo'
import { SHEET_BOUNDS, SHEET_URL } from '@/maps/sheet'
import { dynmapTileUrl, MAPS, voidRows, WORLD_EAST, WORLD_NORTH, WORLD_SOUTH, WORLD_WEST, WORLD_WIDTH } from '@/maps/source'

import { apart, landmarksOf } from './places'

/**
 * A still map, for the files on /govsec, which have no live one: north is
 * up, the land is Rulercraft's own, quietened so that what's drawn on it can
 * be read, and the towns are those the report knows. It fits whatever it's
 * given, drawn in shares of its own width, so that the server can draw it as
 * well as the browser.
 *
 * The land is the live map's one picture of the world (/maps/sheet.webp),
 * and, nearer than that is sharp, a dozen or so of the Rulercraft map's own
 * tiles over it, straight from there: nothing here runs a function.
 */

const RATIO = 1.6
/** How wide it's taken to be until it has been measured, in pixels. */
const WIDTH = 600
/** As near as it goes, in blocks from side to side. */
const CLOSE = 1500
const TILES = 15
/** Narrower than this, the land is drawn from tiles; wider, the nations are named. */
const SHARP = 24_000
const NATIONS = 5000

export type Line = { key: string; from: Point; to: Point; kind: 'way' | 'jump'; width?: number; state?: 'done' | 'on' | 'later' }
/** What stands on the sketch, and how wide (px), for the towns' names to keep clear of. */
export type Mark = { at: Point; size: number }
export type Placed = (at: Point) => CSSProperties
type Frame = { width: number; x: number; z: number }
/** What's in view: blocks to a pixel, whether it's as near as it goes, and how to look closer at some points. */
export type View = { scale: number; nearest: boolean; look: (points: Point[]) => void }

/** Held inside the world, where that's wide enough. */
const frameAbout = ([x, z]: Point, wide: number): Frame => {
  const width = Math.min(WORLD_WIDTH * 1.08, wide)
  const [half, tall] = [width / 2, width / RATIO / 2]
  const middle = 2 * tall >= WORLD_SOUTH - WORLD_NORTH ? 0 : Math.min(WORLD_SOUTH - tall, Math.max(WORLD_NORTH + tall, z))
  return { width, x: (half >= WORLD_EAST ? 0 : Math.min(WORLD_EAST - half, Math.max(WORLD_WEST + half, x))) - half, z: middle - tall }
}

function frameOf(fit: Point[], least = CLOSE): Frame {
  const [xs, zs] = [fit.map(([x]) => x), fit.map(([, z]) => z)]
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  return frameAbout([(minX + maxX) / 2, (minZ + maxZ) / 2], Math.max(least, (maxX - minX) * 1.3, (maxZ - minZ) * 1.35 * RATIO))
}

const holds = (frame: Frame, [x, z]: Point) => {
  const [across, down] = [(x - frame.x) / frame.width, ((z - frame.z) / frame.width) * RATIO]
  return across > 0.06 && across < 0.94 && down > 0.08 && down < 0.92
}

/** The tiles over a frame, at the finest level that takes no more than TILES of them; none where the sheet is sharp enough. */
function tilesOf({ width, x, z }: Frame): { url: string; x: number; z: number; size: number }[] {
  if (width > SHARP) return []
  for (let level = 0; level <= MAPS.flat.maxLevel; level++) {
    const size = (TILE_SIZE / 2) * 2 ** level
    const [left, right] = [Math.floor(Math.max(WORLD_WEST, x) / size), Math.floor((Math.min(WORLD_EAST, x + width) - 1) / size)]
    const [top, bottom] = [z, z + width / RATIO].map((edge) => Math.floor((edge + TILE_SIZE / 2) / size))
    if ((right - left + 1) * (bottom - top + 1) > TILES) continue
    const tiles = []
    for (let row = top; row <= bottom; row++) {
      // Past a pole Dynmap paints the void black; the sheet has the land there.
      const drawn = voidRows(level, row)
      if (drawn.from > 0 || drawn.to < TILE_SIZE) continue
      for (let column = left; column <= right; column++) tiles.push({ url: dynmapTileUrl('flat', level, column, row), x: column * size, z: row * size - TILE_SIZE / 2, size })
    }
    return tiles
  }
  return []
}

function Land({ frame }: { frame: Frame }) {
  const share = (blocks: number) => `${((blocks / frame.width) * 100).toFixed(3)}%`
  const down = (blocks: number) => `${((blocks / frame.width) * RATIO * 100).toFixed(3)}%`
  return (
    <div aria-hidden="true" className="gs-land">
      {/* eslint-disable-next-line @next/next/no-img-element -- the live map's own picture of the world, as it's cached */}
      <img
        alt=""
        decoding="async"
        loading="lazy"
        src={SHEET_URL}
        style={{ left: share(SHEET_BOUNDS.minX - frame.x), top: down(SHEET_BOUNDS.minZ - frame.z), width: share(SHEET_BOUNDS.maxX - SHEET_BOUNDS.minX), height: down(SHEET_BOUNDS.maxZ - SHEET_BOUNDS.minZ) }}
      />
      {tilesOf(frame).map(({ url, x, z, size }) => (
        // eslint-disable-next-line @next/next/no-img-element -- a tile of the Rulercraft map, from there
        <img alt="" decoding="async" key={url} loading="lazy" referrerPolicy="no-referrer" src={url} style={{ left: share(x - frame.x), top: down(z - frame.z), width: share(size * 1.002), height: down(size * 1.002) }} />
      ))}
    </div>
  )
}

type Label = { name: string; at: Point; dx: number; dy: number; side: 'start' | 'end' | 'middle' | null; nation?: true }
/** Names to try for the towns nearest to what's drawn: enough to know one's way by. */
const TOWNS = 60

/**
 * The names on it, each beside its spot wherever it runs into no mark, no
 * edge and no other name: the towns nearest to what's drawn, and, seen from
 * far, the nations by the middlemost of their towns. A town without room
 * for its name keeps its dot.
 */
function labelsOf(report: Report, frame: Frame, px: number, fit: Point[], marks: Mark[]): Label[] {
  const tall = px / RATIO
  const pixel = ([x, z]: Point) => [((x - frame.x) / frame.width) * px, ((z - frame.z) / frame.width) * px]
  const inside = landmarksOf(report)
    .filter(({ at }) => {
      const [x, y] = pixel(at)
      return x > 3 && x < px - 3 && y > 3 && y < tall - 3
    })
    .map((one) => ({ ...one, far: Math.min(...fit.map((at) => apart(at, one.at))) }))
    .sort((a, b) => a.far - b.far)
  const dots = inside.slice(0, TOWNS).map((one) => pixel(one.at))
  const spots = marks.map(({ at, size }) => ({ x: pixel(at)[0], y: pixel(at)[1], r: size / 2 }))
  type Box = { x: number; right: number; y: number; half: number }
  // The scale's place, bottom left.
  const taken: Box[] = [{ x: 0, right: 100, y: tall - 20, half: 14 }]
  const place = (at: Point, length: number, half: number): Omit<Label, 'name' | 'at'> | null => {
    const [x, y] = pixel(at)
    // Clear of the mark that stands on the spot itself.
    const off = Math.max(4, ...spots.map((spot) => (Math.hypot(spot.x - x, spot.y - y) < spot.r ? spot.r + Math.hypot(spot.x - x, spot.y - y) : 0))) + 5
    for (const reach of half > 8 ? [off, off + 22, off + 44] : [off])
      for (const [side, dx, dy] of [['start', reach, 0], ['end', -reach, 0], ['middle', 0, reach + half], ['middle', 0, -reach - half]] as const) {
        const from = x + dx - (side === 'start' ? 0 : side === 'end' ? length : length / 2)
        const box = { x: from, right: from + length, y: y + dy, half }
        if (box.x < 4 || box.right > px - 4 || box.y < half + 3 || box.y > tall - half - 3) continue
        if (taken.some((other) => box.x < other.right + 4 && other.x < box.right + 4 && Math.abs(box.y - other.y) < half + other.half)) continue
        if (spots.some((spot) => spot.x + spot.r > box.x && spot.x - spot.r < box.right && Math.abs(spot.y - box.y) < spot.r + half)) continue
        if (dots.some(([dotX, dotY]) => (dotX !== x || dotY !== y) && dotX + 3 > box.x && dotX - 3 < box.right && Math.abs(dotY - box.y) < half + 2)) continue
        taken.push(box)
        return { side, dx, dy }
      }
    return null
  }
  const nationOf = new Map(report.towns.map((town) => [town.name, town.nation]))
  const lands = new Map<string, Point[]>()
  if (frame.width >= NATIONS)
    for (const { name, at } of inside) {
      const nation = nationOf.get(name)
      if (nation) lands.set(nation, [...(lands.get(nation) ?? []), at])
    }
  const nations = [...lands]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .flatMap(([name, points]): Label[] => {
      const middle: Point = [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length]
      const at = points.reduce((best, one) => (apart(one, middle) < apart(best, middle) ? one : best))
      const spot = place(at, spoken(name).length * 9.8, 9)
      return spot ? [{ name, at, nation: true, ...spot }] : []
    })
  const towns = inside.slice(0, TOWNS).map(({ name, at }): Label => ({ name, at, ...(place(at, spoken(name).length * 7.2, 8) ?? { dx: 0, dy: 0, side: null }) }))
  return [...nations, ...towns]
}

const barOf = (width: number) => [10_000, 5000, 2000, 1000, 500, 200].find((blocks) => blocks <= width * 0.3) ?? 100

/** How wide it's drawn, in pixels. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(WIDTH)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width) || WIDTH))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

export function Sketch({ report, fit, focus, lines, marks = [], className, children }: {
  report: Report
  /** What has to be in it. */
  fit: Point[]
  /** What it can be drawn close about, if it's drawn from far; kept in view then. */
  focus?: Point | null
  lines: Line[]
  marks?: Mark[] | ((view: View) => Mark[])
  className?: string
  children: (at: Placed, view: View) => ReactNode
}) {
  const [ref, px] = useWidth()
  const [near, setNear] = useState<Frame | null>(null)
  if (!fit.length) return null
  const all = frameOf(fit)
  const far = all.width > CLOSE * 1.6
  const close = far && near
  const frame = !close ? all : focus && !holds(near, focus) ? frameAbout(focus, near.width) : near
  const view: View = {
    scale: frame.width / px,
    nearest: frame.width <= CLOSE * 1.05,
    look: (points) => {
      const next = frameOf(points)
      // Hardly any nearer: as near as it goes, then.
      setNear(next.width < frame.width * 0.7 ? next : frameAbout([next.x + next.width / 2, next.z + next.width / RATIO / 2], CLOSE))
    },
  }
  const stand = typeof marks === 'function' ? marks(view) : marks
  const share = ([x, z]: Point) => [((x - frame.x) / frame.width) * 100, ((z - frame.z) / frame.width) * 100]
  const placed: Placed = (at) => {
    const [x, y] = share(at)
    return { left: `${x.toFixed(2)}%`, top: `${(y * RATIO).toFixed(2)}%` }
  }
  const bar = barOf(frame.width)
  const drawn = lines.map((line) => {
    const [[x1, y1], [x2, y2]] = [share(line.from), share(line.to)]
    return { ...line, d: `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}` }
  })
  return (
    <div className={cn('gs-sketch', className)} ref={ref}>
      <div className="gs-sketch-ground" style={{ aspectRatio: RATIO }}>
        <Land frame={frame} />
        <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 100 ${100 / RATIO}`}>
          {drawn.map(({ key, d, width = 2 }) => (
            <path d={d} data-casing="" key={key} strokeWidth={width + 3} />
          ))}
          {drawn.map(({ key, d, kind, width = 2, state }) => (
            <path d={d} data-kind={kind} data-state={state} key={key} strokeWidth={width} />
          ))}
        </svg>
        <div aria-hidden="true">
          {labelsOf(report, frame, px, close && focus ? [focus] : fit, stand).map(({ name, at, dx, dy, side, nation }) => (
            <span className={nation ? 'gs-sketch-nation' : 'gs-sketch-town'} key={`${nation ? 'nation' : 'town'} ${name}`} style={placed(at)}>
              {nation ? null : <i />}
              {side ? (
                <span data-side={side} style={{ left: dx, top: dy }}>
                  {spoken(name)}
                </span>
              ) : null}
            </span>
          ))}
        </div>
        {children(placed, view)}
        <span className="gs-sketch-bar" style={{ width: `${(bar / frame.width) * 100}%` }}>
          <span>{bar.toLocaleString('en-GB')} blocks</span>
        </span>
      </div>
      {far && (close || focus) ? (
        <button className="gs-sketch-zoom" onClick={() => (close ? setNear(null) : setNear(frameAbout(focus!, CLOSE)))} type="button">
          {close ? 'See it all' : 'Look closer'}
        </button>
      ) : null}
    </div>
  )
}
