import { landGrid } from '@/components/maps/panels/worldLazy'
import type { FrontTown } from '@/lib/azeegle'
import { WORLD_NORTH, WORLD_WEST, WORLD_WIDTH } from '@/maps/source'

/**
 * The front page's coverage map, worked out as the page is made: the
 * corner of the world Azania's towns stand in, its land as rows of dots, a
 * place for every town and, where there's room, for its name. The land is
 * the world view's own grid (src/maps/land-grid.ts), so there's no tile to
 * fetch, and it follows the nation: with towns further afield the frame
 * widens and the dots stand further apart.
 */

/** The land grid's cells, half a degree each, are the map's unit. */
const CELL = WORLD_WIDTH / 720
const ROWS = 360

/** The least the frame shows across, its height for its width, and the most dots in a row. */
const LEAST_WIDTH = 60
const HEIGHT_OF_WIDTH = 0.62
const MOST_DOTS = 90

/** A name's size against the frame's width, as it's set on a wide screen: a letter's advance, and a line. */
const LETTER = 0.0128
const LINE = 0.034

export type CoverageTown = FrontTown & {
  /** Its lamp, in per cent of the frame. */
  left: number
  top: number
  /** Which side of the lamp its name goes, clear of the others; null where there's no room for it. */
  side: Side | null
}

type Side = 'right' | 'left' | 'below' | 'above'

export type CoverageMap = {
  width: number
  height: number
  /** The land: dotted strokes, a run of land each, `pitch` between the dots. */
  land: string
  pitch: number
  towns: CoverageTown[]
}

type Box = { x0: number; x1: number; y0: number; y1: number }

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

export function coverageMap(towns: FrontTown[]): CoverageMap {
  const homes = towns.flatMap((town) =>
    town.home ? [{ town, x: (town.home.x - WORLD_WEST) / CELL, y: (town.home.z - WORLD_NORTH) / CELL }] : [],
  )
  const xs = homes.map((home) => home.x)
  const ys = homes.map((home) => home.y)
  const span = homes.length
    ? { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
    : { x0: 0, x1: 720, y0: 30, y1: 300 }

  const across = Math.max(LEAST_WIDTH, (span.x1 - span.x0) * 1.5, ((span.y1 - span.y0) * 1.5) / HEIGHT_OF_WIDTH)
  const pitch = Math.ceil(across / MOST_DOTS)
  const cols = Math.ceil(across / pitch)
  const rows = Math.ceil(cols * HEIGHT_OF_WIDTH)
  const width = cols * pitch
  const height = rows * pitch
  const x0 = Math.round((span.x0 + span.x1 - width) / 2)
  const y0 = Math.round((span.y0 + span.y1 - height) / 2)

  return { width, height, pitch, land: landDots(x0, y0, cols, rows, pitch), towns: named(homes, { x0, y0, width, height }) }
}

/** The land in the frame, a dotted stroke for each run of it: a dot where most of its cells are land. */
function landDots(x0: number, y0: number, cols: number, rows: number, pitch: number): string {
  const grid = landGrid()
  const isLand = (col: number, row: number) => {
    let count = 0
    for (let y = y0 + row * pitch; y < y0 + (row + 1) * pitch; y++) {
      if (y < 0 || y >= ROWS) continue
      for (let x = x0 + col * pitch; x < x0 + (col + 1) * pitch; x++) {
        // East of the date line is its west again.
        count += grid.cells[y * grid.cols + (((x % grid.cols) + grid.cols) % grid.cols)]
      }
    }
    return count * 2 > pitch * pitch
  }
  let path = ''
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!isLand(col, row)) continue
      const start = col
      while (col + 1 < cols && isLand(col + 1, row)) col++
      // A lone dot still needs a length to be drawn at all.
      path += `M${(start + 0.5) * pitch} ${(row + 0.5) * pitch}h${(col - start) * pitch || 0.01}`
    }
  }
  return path
}

/** The towns' places, and a side for each name: the biggest towns choose first, right of the lamp if they can. */
function named(
  homes: { town: FrontTown; x: number; y: number }[],
  { x0, y0, width, height }: { x0: number; y0: number; width: number; height: number },
): CoverageTown[] {
  // In fractions of the frame's width, both ways.
  const spots = homes.map(({ town, x, y }) => ({ town, x: (x - x0) / width, y: (y - y0) / width }))
  const lamp = LINE * 0.5
  const taken: Box[] = spots.map(({ x, y }) => ({ x0: x - lamp, x1: x + lamp, y0: y - lamp, y1: y + lamp }))
  const sides = new Map<string, Side | null>()
  for (const { town, x, y } of [...spots].sort((a, b) => b.town.residents - a.town.residents)) {
    const long = town.name.length * LETTER
    const boxes: [Side, Box][] = [
      ['right', { x0: x + lamp, x1: x + lamp + long, y0: y - LINE / 2, y1: y + LINE / 2 }],
      ['left', { x0: x - lamp - long, x1: x - lamp, y0: y - LINE / 2, y1: y + LINE / 2 }],
      ['below', { x0: x - long / 2, x1: x + long / 2, y0: y + lamp, y1: y + lamp + LINE }],
      ['above', { x0: x - long / 2, x1: x + long / 2, y0: y - lamp - LINE, y1: y - lamp }],
    ]
    const free = boxes.find(([, box]) => box.x0 > 0 && box.x1 < 1 && !taken.some((other) => overlaps(box, other)))
    sides.set(town.slug, free?.[0] ?? null)
    if (free) taken.push(free[1])
  }
  return spots.map(({ town, x, y }) => ({
    ...town,
    left: x * 100,
    top: ((y * width) / height) * 100,
    side: sides.get(town.slug) ?? null,
  }))
}
