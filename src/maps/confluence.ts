import type { Point } from './geo'
import type { Water } from './waters'

/**
 * Where wide rivers meet (./waters.ts): a river running into another, two
 * crossing, two coming together at a sharp angle. Each is laid bank to bank
 * on its own; here they're made one surface. Where two overlap, the water
 * is one of theirs alone: the river another runs into has it, and of two
 * that cross, the wider. No bank is drawn inside another river; where the
 * banks of two meet, the corner between them is rounded off, as a mouth
 * wears; and where water lies against a bed still to be dug, the water's
 * edge is kept, so it stops there. Pure functions only, worked out once
 * for the rivers that meet and kept by whoever draws them.
 */

/** A river as it's laid: all of it as one ring, its pieces with water and those still dry, the two ends of its line, and its widest. */
export type River = { whole: Point[]; done: Water[]; open: Water[]; ends: [Point, Point]; widest: number }

export type State = 'done' | 'open'

/** A length of bank to draw: of a piece with water or a dry one (`piece` is its place among those), or, as an `edge`, where water stops against a dry bed. */
export type Bank = { points: Point[]; state: State; piece: number; edge: boolean }

/** A rounded corner where two banks meet: the ground it adds, to fill, and the curve that is its bank. */
export type Fillet = { ring: Point[]; curve: Point[]; state: State }

/** A river among the others: the rivers whose ground is taken out of its own (by their place in the list), its banks as they're drawn, and the corners it's given. */
export type Joined = { over: number[]; banks: Bank[]; fillets: Fillet[] }

type Box = [minX: number, minZ: number, maxX: number, maxZ: number]

/** As near as two points are one, in blocks. */
const SAME = 1e-3
const EPSILON = 1e-9
/** How far back from the corner a mouth is rounded: this share of the narrower river, never more than so many blocks, nor than this share of the bank there is. */
const ROUND = { share: 0.3, most: 16, ofBank: 0.45, least: 0.75 } as const
const CURVE = 10

const boxOf = (points: Point[]): Box => {
  let [minX, minZ, maxX, maxZ] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, z] of points) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  return [minX, minZ, maxX, maxZ]
}
const boxesMeet = (a: Box, b: Box) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
const inBox = ([x, z]: Point, box: Box) => x >= box[0] - SAME && x <= box[2] + SAME && z >= box[1] - SAME && z <= box[3] + SAME
const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/*
 * A ring's edges by the bands of the map they lie in, north to south, so a
 * spot or a short line is held against the few edges level with it and not
 * all of a long river's. Kept by the ring: a river's rings stay as they
 * are while another is drawn beside it.
 */
const BAND = 16
type Bands = { ring: Point[]; rows: Map<number, number[]> }
const banded = new WeakMap<Point[], Bands>()
const rowOf = (z: number) => Math.floor(z / BAND)

function bandsOf(ring: Point[]): Bands {
  const kept = banded.get(ring)
  if (kept) return kept
  const rows = new Map<number, number[]>()
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [from, to] = [rowOf(Math.min(ring[i][1], ring[j][1]) - SAME), rowOf(Math.max(ring[i][1], ring[j][1]) + SAME)]
    for (let row = from; row <= to; row++) {
      const edges = rows.get(row)
      if (edges) edges.push(i)
      else rows.set(row, [i])
    }
  }
  const bands = { ring, rows }
  banded.set(ring, bands)
  return bands
}

/** Where a point lies by a ring: inside it, outside, or on its edge. */
export function sideOf([x, z]: Point, ring: Point[]): 'in' | 'out' | 'on' {
  let inside = false
  for (const i of bandsOf(ring).rows.get(rowOf(z)) ?? []) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[i ? i - 1 : ring.length - 1]
    const [dx, dz] = [xj - xi, zj - zi]
    const span = dx * dx + dz * dz
    // On this edge: as near to it as two points are one.
    const t = span > 0 ? Math.min(1, Math.max(0, ((x - xi) * dx + (z - zi) * dz) / span)) : 0
    if (Math.hypot(x - xi - dx * t, z - zi - dz * t) < SAME) return 'on'
    if (zi > z !== zj > z && x < (dx * (z - zi)) / dz + xi) inside = !inside
  }
  return inside ? 'in' : 'out'
}

/** How far along a→b, from 0 to 1, each edge of the ring crosses it. */
function crossings(a: Point, b: Point, ring: Point[], into: number[]) {
  const [rx, rz] = [b[0] - a[0], b[1] - a[1]]
  const { rows } = bandsOf(ring)
  const [first, last] = [rowOf(Math.min(a[1], b[1])), rowOf(Math.max(a[1], b[1]))]
  for (let row = first; row <= last; row++) {
    for (const i of rows.get(row) ?? []) {
      const [c, d] = [ring[i ? i - 1 : ring.length - 1], ring[i]]
      // An edge through several bands is met in each: taken in the first of them that the line is in too.
      if (row > first && rowOf(Math.min(c[1], d[1]) - SAME) < row) continue
      const [sx, sz] = [d[0] - c[0], d[1] - c[1]]
      const cross = rx * sz - rz * sx
      if (Math.abs(cross) < EPSILON) continue
      const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / cross
      const u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / cross
      if (t > EPSILON && t < 1 - EPSILON && u >= -EPSILON && u <= 1 + EPSILON) into.push(t)
    }
  }
}

const lengthOf = (points: Point[]) => points.reduce((sum, point, i) => (i ? sum + apart(points[i - 1], point) : 0), 0)

/** The first `length` blocks of a line, and the rest of it from there. */
function parted(points: Point[], length: number): [Point[], Point[]] {
  let left = length
  for (let i = 1; i < points.length; i++) {
    const step = apart(points[i - 1], points[i])
    if (step >= left) {
      const at = mix(points[i - 1], points[i], step > 0 ? left / step : 0)
      return [[...points.slice(0, i), at], [at, ...points.slice(i)]]
    }
    left -= step
  }
  return [points, points.slice(-1)]
}

/** A length of bank outside every other river, and whether each end of it is where it runs into one. */
type Run = { river: number; state: State; piece: number; points: Point[]; meets: [boolean, boolean]; trim: [number, number] }

/**
 * The rivers as one surface. For each, in the order given: whose ground is
 * taken out of its own, its banks, and the rounded corners that are its to
 * draw. One that meets no other comes back as it was laid.
 */
export function confluences(rivers: readonly River[]): Joined[] {
  const boxes = rivers.map((river) => boxOf(river.whole))
  const near = rivers.map((_, i) => rivers.flatMap((__, j) => (j !== i && boxesMeet(boxes[i], boxes[j]) ? [j] : [])))
  // Who has the water where two overlap: the one fewer of whose ends lie in another river (it's run into, it doesn't
  // run in), then the wider, then the first. One order for all of them, so three that meet still share it out once.
  const ends = rivers.map((river, i) => river.ends.filter((end) => near[i].some((j) => inBox(end, boxes[j]) && sideOf(end, rivers[j].whole) !== 'out')).length)
  const order = rivers.map((_, i) => i).sort((a, b) => ends[a] - ends[b] || rivers[b].widest - rivers[a].widest || a - b)
  const rank = rivers.map((_, i) => order.indexOf(i))
  const pieces = rivers.map((river) => [...river.done, ...river.open].map((piece) => ({ ring: piece.ring, box: boxOf(piece.ring) })))
  const doneBoxes = rivers.map((river) => river.done.map((piece) => boxOf(piece.ring)))
  const stateAt = (j: number, point: Point): State =>
    rivers[j].done.some((piece, k) => inBox(point, doneBoxes[j][k]) && sideOf(point, piece.ring) !== 'out') ? 'done' : 'open'

  const met = rivers.map(() => new Set<number>())
  /** What a spot on river i's bank is: its bank still, nothing (inside another river), or the edge of water against a dry bed. */
  const classOf = (i: number, state: State, point: Point): 'bank' | 'none' | 'edge' => {
    let under = -1
    for (const j of near[i]) {
      if (!inBox(point, boxes[j])) continue
      const side = sideOf(point, rivers[j].whole)
      const above = rank[j] < rank[i]
      // Bank on bank, as two rivers drawn on one line have it: the one that has the water keeps its bank.
      if (side === 'out' || (side === 'on' && !above)) continue
      met[i].add(j)
      met[j].add(i)
      if (above) return 'none'
      if (under < 0 || rank[j] < rank[under]) under = j
    }
    if (under < 0) return 'bank'
    return stateAt(under, point) === state ? 'none' : 'edge'
  }

  const banks: Bank[][] = rivers.map(() => [])
  const runs: Run[] = []
  rivers.forEach((river, i) => {
    const lay = (state: State) => (water: Water, piece: number) => {
      for (const line of [water.left, water.right]) {
        if (line.length < 2) continue
        if (!near[i].length) {
          banks[i].push({ points: line, state, piece, edge: false })
          continue
        }
        // The bank in the lengths that are one thing: cut wherever it crosses another river's bank, or the end of a piece of one.
        let kind: 'bank' | 'none' | 'edge' | null = null
        let points: Point[] = []
        let run: Run | null = null
        const close = (meets: boolean) => {
          if (kind === 'edge' && points.length > 1) banks[i].push({ points, state, piece, edge: true })
          if (run) run.meets[1] = meets
        }
        for (let n = 1; n < line.length; n++) {
          const [a, b] = [line[n - 1], line[n]]
          const box: Box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]
          const cuts: number[] = []
          for (const j of near[i]) {
            if (!boxesMeet(box, boxes[j])) continue
            for (const other of pieces[j]) if (boxesMeet(box, other.box)) crossings(a, b, other.ring, cuts)
          }
          const stops = [0, ...cuts.sort((x, y) => x - y).filter((t, k, all) => !k || t - all[k - 1] > EPSILON), 1]
          for (let k = 1; k < stops.length; k++) {
            const [from, to] = [mix(a, b, stops[k - 1]), mix(a, b, stops[k])]
            const next = classOf(i, state, mix(from, to, 0.5))
            if (next !== kind) {
              close(true)
              kind = next
              points = [from]
              run = null
              if (kind === 'bank') {
                run = { river: i, state, piece, points, meets: [n > 1 || k > 1, false], trim: [0, 0] }
                runs.push(run)
              }
            }
            if (apart(points[points.length - 1], to) > EPSILON) points.push(to)
          }
        }
        close(false)
      }
    }
    river.done.forEach(lay('done'))
    river.open.forEach(lay('open'))
  })

  // The corners: where a bank of one river and a bank of another both stop at the same spot, each outside the other.
  const fillets: Fillet[][] = rivers.map(() => [])
  type End = { run: Run; end: 0 | 1; at: Point }
  const stops: End[] = runs.flatMap((run) =>
    ([0, 1] as const).flatMap((end) => (run.meets[end] && run.points.length > 1 ? [{ run, end, at: run.points[end ? run.points.length - 1 : 0] }] : [])),
  )
  const taken = new Set<End>()
  for (const a of stops) {
    if (taken.has(a)) continue
    const b = stops.find((other) => other !== a && !taken.has(other) && other.run.river !== a.run.river && apart(other.at, a.at) < SAME * 10)
    if (!b) continue
    taken.add(a)
    taken.add(b)
    const outward = ({ run, end }: End) => (end ? [...run.points].reverse() : run.points)
    const [along, beside] = [outward(a), outward(b)]
    const reach = Math.min(
      ROUND.most,
      ROUND.share * Math.min(rivers[a.run.river].widest, rivers[b.run.river].widest),
      ROUND.ofBank * lengthOf(along),
      ROUND.ofBank * lengthOf(beside),
    )
    if (reach < ROUND.least) continue
    const [first] = parted(along, reach)
    const [second] = parted(beside, reach)
    const [from, to] = [first[first.length - 1], second[second.length - 1]]
    // From the one bank round to the other, drawn towards the corner and never reaching it.
    const curve = Array.from({ length: CURVE + 1 }, (_, n): Point => {
      const t = n / CURVE
      return mix(mix(from, a.at, t), mix(a.at, to, t), t)
    })
    // Water in the corner where both have water; a dry bed where either is still to be dug, the water keeping its own bank.
    const state: State = a.run.state === 'done' && b.run.state === 'done' ? 'done' : 'open'
    for (const stop of [a, b]) if (stop.run.state === state) stop.run.trim[stop.end] = reach
    const lower = rank[a.run.river] > rank[b.run.river] ? a.run.river : b.run.river
    fillets[lower].push({ ring: [...first, ...curve.slice(1), ...[...second].reverse().slice(1)], curve, state })
  }

  for (const run of runs) {
    let points = run.points
    if (run.trim[0]) points = parted(points, run.trim[0])[1]
    if (run.trim[1]) points = parted([...points].reverse(), run.trim[1])[1].reverse()
    if (points.length > 1) banks[run.river].push({ points, state: run.state, piece: run.piece, edge: false })
  }

  return rivers.map((_, i) => ({ over: [...met[i]].filter((j) => rank[j] < rank[i]).sort((a, b) => a - b), banks: banks[i], fillets: fillets[i] }))
}

/** Whose water a spot is, by their places in the list: the one river that has it where several overlap, none on dry land. Rounded corners aside. */
export function riverAt(rivers: readonly River[], joined: readonly Joined[], point: Point): number[] {
  return rivers.flatMap((river, i) =>
    sideOf(point, river.whole) !== 'out' && !joined[i].over.some((j) => sideOf(point, rivers[j].whole) !== 'out') ? [i] : [],
  )
}
