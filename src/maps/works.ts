import type { Point } from './geo'
import { distanceAlong, sliceAlong, stationed } from './lanes'

/**
 * What's under construction on Azeegle Maps. A place just says so
 * (Places → underConstruction). A road, a railway or a river is finished
 * bit by bit, often from several ends at once, so it keeps which stretches
 * of it are done (Roads → built): from so many blocks along its course to
 * so many, as its lanes' changes are kept (./lanes.ts). A list, an empty one
 * too, means it's under construction; none at all, that it's finished, as
 * nearly every road is. So the map draws the whole course that's planned
 * and fills in the stretches that are done, and one whose last gap closes
 * is finished by that alone (settled).
 *
 * A stretch lies on the ground, not on the line's points: when the course
 * is changed, its ends stay at the spots they were (keptOnGround), so a
 * bend drawn better, or the line carried further, says nothing new about
 * what's done. Pure functions only: safe on the server and in the browser.
 */

/** From and to, in blocks along the course as drawn. */
export type Stretch = [from: number, to: number]

/** At most this many stretches of one road. */
export const MAX_STRETCHES = 60
/** A gap, or a stretch, shorter than this many blocks is none. */
export const LEAST_STRETCH = 1

const half = (n: number) => Math.round(n * 2) / 2

/** The stretches kept, or null for a road that's finished (or a value that's none). */
export function parseBuilt(value: unknown): Stretch[] | null {
  if (!Array.isArray(value)) return null
  return value
    .filter((stretch): stretch is Stretch => Array.isArray(stretch) && stretch.length === 2 && stretch.every((n) => typeof n === 'number' && Number.isFinite(n)))
    .slice(0, MAX_STRETCHES)
}

/** What's wrong with stretches about to be kept, or null. */
export function builtProblem(value: unknown): string | null {
  if (value == null) return null
  const right =
    Array.isArray(value) &&
    value.length <= MAX_STRETCHES &&
    value.every((s) => Array.isArray(s) && s.length === 2 && s.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) && s[0] <= s[1])
  return right ? null : `Up to ${MAX_STRETCHES} stretches, each [from, to] in blocks along the road.`
}

/** The stretches in order, within the road, those that touch made one, to the half block. */
export function tidyStretches(stretches: readonly Stretch[], length: number): Stretch[] {
  const inside = stretches
    .map(([a, b]): Stretch => [Math.max(0, Math.min(a, b)), Math.min(length, Math.max(a, b))])
    .filter(([from, to]) => to - from >= LEAST_STRETCH)
    .sort((a, b) => a[0] - b[0])
  const out: Stretch[] = []
  for (const [from, to] of inside) {
    const last = out.at(-1)
    if (last && from - last[1] < LEAST_STRETCH) last[1] = Math.max(last[1], to)
    else out.push([from, to])
  }
  // An end that reaches the road's own stays there exactly: its length needn't fall on a half block.
  return out.map(([from, to]) => [from < LEAST_STRETCH ? 0 : half(from), length - to < LEAST_STRETCH ? length : half(to)])
}

/** What's still open: the gaps between the stretches that are done. */
export function openStretches(built: readonly Stretch[], length: number): Stretch[] {
  const out: Stretch[] = []
  let at = 0
  for (const [from, to] of tidyStretches(built, length)) {
    if (from > at) out.push([at, from])
    at = to
  }
  if (length - at >= LEAST_STRETCH) out.push([at, length])
  return out
}

/** With the road done from one spot along it to another. */
export const withBuilt = (built: readonly Stretch[], from: number, to: number, length: number): Stretch[] => tidyStretches([...built, [from, to]], length)

/** With the road open again from one spot along it to another. */
export function withOpened(built: readonly Stretch[], from: number, to: number, length: number): Stretch[] {
  const [a, b] = [Math.min(from, to), Math.max(from, to)]
  return tidyStretches(
    tidyStretches(built, length).flatMap(([s, e]): Stretch[] => [
      [s, Math.min(e, a)],
      [Math.max(s, b), e],
    ]).filter(([s, e]) => e > s),
    length,
  )
}

/** How far a road under construction is: the blocks that are done, of how many, and the share, which says 0 or 100 only when it's so. */
export function progressOf(built: readonly Stretch[], length: number): { done: number; length: number; percent: number } {
  const done = tidyStretches(built, length).reduce((sum, [from, to]) => sum + to - from, 0)
  const share = length > 0 ? (100 * done) / length : 0
  const percent = done <= 0 ? 0 : length - done < LEAST_STRETCH ? 100 : Math.min(99, Math.max(1, Math.round(share)))
  return { done, length, percent }
}

/**
 * The stretches as they're kept: null once nothing is open, so the road is
 * under construction no more. One whose full length isn't decided yet
 * (Roads → openEnded) goes on past what's drawn, so it's never finished by
 * that, only by whoever says so.
 */
export function settled(built: readonly Stretch[] | null, length: number, openEnded = false): Stretch[] | null {
  if (!built) return null
  const tidy = tidyStretches(built, length)
  return !openEnded && length > 0 && !openStretches(tidy, length).length ? null : tidy
}

const lengthOf = (course: Point[]): number => stationed(course, []).along.at(-1) ?? 0
const at = (points: Point[], spot: Point) => points.some(([x, z]) => Math.hypot(x - spot[0], z - spot[1]) < 0.5)

/** A road's points and the course drawn through them (geo.ts → roadCourse). */
export type Laid = { line: Point[]; course: Point[] }

const same = (a: Point[], b: Point[]) => a === b || (a.length === b.length && a.every(([x, z], i) => x === b[i][0] && z === b[i][1]))

/**
 * Where spots along a road's course lie after it was changed, or the road
 * turned about: each stays where it was on the ground, or as near as the
 * new course comes to it. One at the road's own end goes with that end when
 * it's moved or taken out, and stays behind when the line is carried on
 * past it.
 */
export function movedSpots(spots: readonly number[], before: Laid, after: Laid): (s: number) => number {
  if (before.course.length < 2 || after.course.length < 2) return () => 0
  if (same(before.course, after.course)) return (s) => s
  const was = lengthOf(before.course)
  const is = lengthOf(after.course)
  const grew = after.line.length > before.line.length
  const { points, along } = stationed(before.course, [...spots])
  return (s) => {
    if (!grew && s < LEAST_STRETCH && !at(after.line, before.line[0])) return 0
    if (!grew && was - s < LEAST_STRETCH && !at(after.line, before.line[before.line.length - 1])) return is
    let near = 0
    for (let i = 1; i < along.length; i++) if (Math.abs(along[i] - s) < Math.abs(along[near] - s)) near = i
    return distanceAlong(after.course, points[near])
  }
}

/** The stretches after the road's course was changed: each where it was on the ground (movedSpots), so what's added to the line isn't done yet. */
export function keptOnGround(built: readonly Stretch[] | null, before: Laid, after: Laid): Stretch[] | null {
  if (!built) return null
  if (before.course.length < 2 || after.course.length < 2) return []
  const moved = movedSpots(built.flat(), before, after)
  return tidyStretches(built.map(([from, to]): Stretch => [moved(from), moved(to)]), lengthOf(after.course))
}

/** Pieces of the course, one for each stretch, with how far along it each of their points lies. */
function sliceStretches(course: Point[], stretches: readonly Stretch[]): { points: Point[]; along: number[] }[] {
  const { points, along } = stationed(course, [])
  return stretches.map(([from, to]) => sliceAlong(points, along, from, to))
}

/** The course cut into the pieces that are done and those still open, each a line of its own; all of it done for a road that's finished. */
export function courseWorks(course: Point[], built: readonly Stretch[] | null): { done: Point[][]; open: Point[][] } {
  if (!built || course.length < 2) return { done: [course], open: [] }
  const length = lengthOf(course)
  const pieces = (stretches: Stretch[]) => sliceStretches(course, stretches).map((piece) => piece.points)
  return { done: pieces(tidyStretches(built, length)), open: pieces(openStretches(built, length)) }
}
