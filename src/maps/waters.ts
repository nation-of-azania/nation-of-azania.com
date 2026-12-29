import type { Point } from './geo'
import { acrossCourse, distanceAlong, offsetCourse, sliceAlong, stationed } from './lanes'
import { movedSpots, openStretches, tidyStretches, type Laid, type Stretch } from './works'

/**
 * How wide a river or a canal is on Azeegle Maps (Roads → widths): its
 * width in blocks at spots along its course, eased from one spot to the
 * next. One spot makes a canal the same width all along, or a river
 * between quays; more of them let it open out and draw in as a natural one
 * does. Its line runs down the middle. Without any it's drawn by its class,
 * as a stream. Like what's done of it (./works.ts), a spot lies on the
 * ground and stays there when the course is changed. Pure functions only.
 */

/** So many blocks along the course, so many wide. */
export type WidthSpot = [at: number, blocks: number]

export const WIDTH = { min: 1, max: 400, usual: 12 } as const
export const MAX_WIDTHS = 80
/** Two spots nearer than this are one. */
const APART = 4
/** How finely the banks follow the easing between two spots, in blocks. */
const STEP = 8

const half = (n: number) => Math.round(n * 2) / 2
export const clampWidth = (blocks: number): number => Math.min(WIDTH.max, Math.max(WIDTH.min, half(blocks)))
const isSpot = (value: unknown): value is WidthSpot => Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && Number.isFinite(n))

/** The widths kept, in order along the course, or null for a waterway drawn by its class. */
export function parseWidths(value: unknown): WidthSpot[] | null {
  if (!Array.isArray(value)) return null
  const spots = value
    .filter(isSpot)
    .slice(0, MAX_WIDTHS)
    .map(([at, blocks]): WidthSpot => [Math.max(0, half(at)), clampWidth(blocks)])
    .sort((a, b) => a[0] - b[0])
    .filter(([at], i, all) => i === 0 || at - all[i - 1][0] >= APART)
  return spots.length ? spots : null
}

/** What's wrong with widths about to be kept, or null. */
export function widthsProblem(value: unknown): string | null {
  if (value == null) return null
  const right = Array.isArray(value) && value.length <= MAX_WIDTHS && value.every((spot) => isSpot(spot) && spot[0] >= 0 && spot[1] >= WIDTH.min && spot[1] <= WIDTH.max)
  return right ? null : `Up to ${MAX_WIDTHS} spots, each [blocks along it, ${WIDTH.min} to ${WIDTH.max} blocks wide].`
}

/** How wide it is `s` blocks along: as at the nearest spot before the first and after the last, eased between two. */
export function widthAt(widths: readonly WidthSpot[], s: number): number {
  const next = widths.findIndex(([at]) => at >= s)
  if (next < 0) return widths[widths.length - 1]?.[1] ?? 0
  if (next === 0) return widths[0][1]
  const [[from, a], [to, b]] = [widths[next - 1], widths[next]]
  const t = (s - from) / (to - from)
  return a + (b - a) * t * t * (3 - 2 * t)
}

/** With this width at a spot along it, in place of one that near; the rest stays. */
export const withWidthAt = (widths: readonly WidthSpot[] | null, at: number, blocks: number): WidthSpot[] =>
  parseWidths([...(widths ?? []).filter(([s]) => Math.abs(s - at) >= APART), [at, blocks]]) ?? []

/** Without the spot nearest there; never without the last one. */
export function withoutWidthAt(widths: readonly WidthSpot[], at: number): WidthSpot[] {
  if (widths.length < 2) return [...widths]
  const near = widths.reduce((best, [s], i) => (Math.abs(s - at) < Math.abs(widths[best][0] - at) ? i : best), 0)
  return widths.filter((_, i) => i !== near)
}

/** The same shape, wider or narrower as a whole: `blocks` at its widest. */
export function withWidestAs(widths: readonly WidthSpot[], blocks: number): WidthSpot[] {
  const widest = Math.max(...widths.map(([, width]) => width))
  return widths.map(([at, width]) => [at, clampWidth((width * blocks) / widest)])
}

/** The widths after the course was changed or turned about: each where it lay on the ground (./works.ts → movedSpots). */
export function widthsOnGround(widths: readonly WidthSpot[] | null, before: Laid, after: Laid): WidthSpot[] | null {
  if (!widths) return null
  const moved = movedSpots(widths.map(([at]) => at), before, after)
  return parseWidths(widths.map(([at, blocks]) => [moved(at), blocks]))
}

/** The river's two banks along its whole course, curving as its width eases. */
function banksOf(course: Point[], widths: readonly WidthSpot[], length: number): { left: Point[]; right: Point[] } {
  // Points between, where the width changes, so the banks curve with it.
  const eased = widths.length > 1 ? Array.from({ length: Math.floor(length / STEP) }, (_, i) => (i + 1) * STEP) : []
  const { points, along } = stationed(course, eased)
  const aside = along.map((s) => widthAt(widths, s) / 2)
  return { left: offsetCourse(points, aside.map((blocks) => -blocks)), right: offsetCourse(points, aside) }
}

/** Cuts a bank from one spot along the river to another: at the point of the bank straight across from each, never behind the cut before. */
function bankCutter(course: Point[], widths: readonly WidthSpot[], bank: Point[], side: 0 | 1, stations: number[], length: number): (from: number, to: number) => Point[] {
  const { points, along } = stationed(bank, [])
  const end = along.at(-1) ?? 0
  let reached = 0
  const cuts = new Map(
    stations.map((s): [number, number] => {
      const half = widthAt(widths, s) / 2
      const across = s <= 0 || s >= length ? null : acrossCourse(course, s, half, half)
      reached = Math.max(reached, s <= 0 ? 0 : across ? distanceAlong(points, across[side]) : end)
      return [s, reached]
    }),
  )
  return (from, to) => sliceAlong(points, along, cuts.get(from) ?? 0, cuts.get(to) ?? end).points
}

/** A stretch of water: the ring to fill, and its banks, to draw as lines. */
export type Water = { ring: Point[]; left: Point[]; right: Point[]; from: number; to: number }

/**
 * A waterway at its true width, in the pieces that are there and those
 * still to be dug, each a ring closed on itself with its two banks; all of
 * it there for one that's finished (`built` null). The banks are laid along
 * the whole river and then cut, so two pieces side by side share the edge
 * between them, in the sharpest bend too. `whole` is all of it as one.
 */
export function waterAreas(course: Point[], widths: readonly WidthSpot[], built: readonly Stretch[] | null): { done: Water[]; open: Water[]; whole: Water | null } {
  if (course.length < 2 || !widths.length) return { done: [], open: [], whole: null }
  const length = stationed(course, []).along.at(-1) ?? 0
  const done: Stretch[] = built ? tidyStretches(built, length) : [[0, length]]
  const open = built ? openStretches(built, length) : []
  const stations = [...new Set([0, length, ...done.flat(), ...open.flat()])].sort((a, b) => a - b)
  const banks = banksOf(course, widths, length)
  const leftOf = bankCutter(course, widths, banks.left, 0, stations, length)
  const rightOf = bankCutter(course, widths, banks.right, 1, stations, length)
  const area = ([from, to]: Stretch): Water => {
    const [left, right] = [leftOf(from, to), rightOf(from, to)]
    return { ring: [...left, ...[...right].reverse()], left, right, from, to }
  }
  return { done: done.map(area), open: open.map(area), whole: area([0, length]) }
}
