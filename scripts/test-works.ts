/**
 * What's done of a road or a river under construction (src/maps/works.ts),
 * checked without a browser: stretches kept in order and made one where they
 * touch, taken away again, how far along it all is, finished by itself once
 * the last gap closes, and lying where they were on the ground when the
 * course is redrawn, carried on or turned about. And how wide a river is
 * along its course (src/maps/waters.ts), and that every point of a long one
 * can be got at in the editor (src/components/maps/editor/points.ts).
 *
 *   pnpm test:works
 */
import { FEW_POINTS, roomFor } from '../src/components/maps/editor/points'
import { pathLength, roadCourse, type Point } from '../src/maps/geo'
import { confluences, riverAt, sideOf, type River } from '../src/maps/confluence'
import { parseWidths, waterAreas, widthAt, widthsOnGround, widthsProblem, withoutWidthAt, withWidestAs, withWidthAt } from '../src/maps/waters'
import { builtProblem, courseWorks, keptOnGround, openStretches, parseBuilt, progressOf, settled, tidyStretches, withBuilt, withOpened, type Stretch } from '../src/maps/works'

let failed = 0
const check = (what: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failed++
  console.log(`${ok ? '  ok ' : 'FAIL '} ${what}${ok ? '' : `\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`}`)
}
const laid = (line: Point[], shape: 'straight' | 'curved' = 'straight') => ({ line, course: roadCourse(line, shape) })
const round = (stretches: Stretch[] | null) => stretches?.map(([a, b]) => [Math.round(a), Math.round(b)])

check('in order, and one where they touch', tidyStretches([[60, 80], [0, 20], [20, 40]], 100), [[0, 40], [60, 80]])
check('never past the end, nor shorter than a block', tidyStretches([[90, 140], [10, 10.4]], 100), [[90, 100]])
check('an end that falls between half blocks is kept whole', tidyStretches([[50, 99.9]], 100.3), [[50, 100.3]])
check('what’s still open', openStretches([[0, 40], [60, 80]], 100), [[40, 60], [80, 100]])
check('nothing done: all of it is open', openStretches([], 100), [[0, 100]])
check('a stretch dug between two', withBuilt([[0, 40], [60, 100]], 35, 62, 100), [[0, 100]])
check('one opened again in the middle', withOpened([[0, 100]], 70, 30, 100), [[0, 30], [70, 100]])
check('opened past an end', withOpened([[0, 50]], 40, 90, 100), [[0, 40]])

check('how far: some', progressOf([[0, 25], [50, 75]], 100), { done: 50, length: 100, percent: 50 })
check('never 100 while a gap is left', progressOf([[0, 997]], 1000).percent, 99)
check('nor 0 once begun', progressOf([[0, 2]], 1000).percent, 1)
check('0 and 100 when it’s so', [progressOf([], 100).percent, progressOf([[0, 100]], 100).percent], [0, 100])
check('finished by itself once the last gap closes', settled([[0, 60], [60, 100]], 100), null)
check('nothing done yet is still under construction', settled([], 100), [])
check('and a finished road stays finished', settled(null, 100), null)

const line: Point[] = [[0, 0], [100, 0], [100, 100]]
check('the same course: nothing changes', keptOnGround([[0, 50], [120, 200]], laid(line), laid(line)), [[0, 50], [120, 200]])
check('a point put in on the line', keptOnGround([[0, 50], [120, 200]], laid(line), laid([[0, 0], [30, 0], [100, 0], [100, 100]])), [[0, 50], [120, 200]])
check('carried on past its end: what’s added isn’t done', keptOnGround([[0, 200]], laid(line), laid([...line, [100, 150]])), [[0, 200]])
check('carried on from its start', keptOnGround([[0, 50]], laid(line), laid([[-40, 0], ...line])), [[40, 90]])
check('its end moved a little: still done to the end', round(keptOnGround([[150, 200]], laid(line), laid([[0, 0], [100, 0], [100, 110]]))), [[150, 210]])
check('its last point taken out', round(keptOnGround([[0, 200]], laid(line), laid([[0, 0], [100, 0]]))), [[0, 100]])
check('turned about', keptOnGround([[0, 50]], laid(line), laid([...line].reverse())), [[150, 200]])
check('a finished one has none to keep', keptOnGround(null, laid(line), laid([...line].reverse())), null)
{
  const river: Point[] = [[0, 0], [60, 30], [120, -20], [200, 10]]
  const course = roadCourse(river, 'curved')
  const length = pathLength(course)
  const works = courseWorks(course, [[0, 40], [90, length]])
  check('a curved course cut into its pieces', [works.done.length, works.open.length], [2, 1])
  check('together as long as the whole', Math.abs([...works.done, ...works.open].reduce((sum, piece) => sum + pathLength(piece), 0) - length) < 0.01, true)
  check('the open piece begins where the done one ends', works.done[0].at(-1), works.open[0][0])
}
check('a finished road is one piece, all of it done', courseWorks(line, null), { done: [line], open: [] })

check('read back', parseBuilt([[0, 5], 'x', [1], [3, 9]]), [[0, 5], [3, 9]])
check('no list is none', [parseBuilt(null), parseBuilt({}), parseBuilt(undefined)], [null, null, null])
check('refused: turned about, too few, no list', [[[5, 1]], [[5]], 'all'].map((value) => builtProblem(value) !== null), [true, true, true])
check('kept: none, an empty one, a right one', [null, [], [[0, 5]]].map(builtProblem), [null, null, null])

// A river's width along its course.
const ring = (points: Point[]) => Math.abs(points.reduce((sum, [x, z], i) => { const [nx, nz] = points[(i + 1) % points.length]; return sum + x * nz - nx * z }, 0) / 2)
const straight: Point[] = [[0, 0], [200, 0]]
check('one width is the same all along', [0, 90, 500].map((s) => widthAt([[50, 45]], s)), [45, 45, 45])
check('eased between two, and flat beyond them', [0, 50, 100, 150, 200].map((s) => widthAt([[50, 20], [150, 60]], s)), [20, 20, 40, 60, 60])
check('kept in order, within bounds, never two in one spot', parseWidths([[120, 9999], [10, 40], [11, 60], ['x', 2]]), [[10, 40], [120, 400]])
check('no spots: drawn by its class', [parseWidths([]), parseWidths(null), parseWidths('wide')], [null, null, null])
check('what a width can’t be', [[[0, 0]], [[-1, 5]], [[0, 401]], 'x', [[1]]].map((v) => widthsProblem(v) != null), [true, true, true, true, true])
check('and can', [null, [], [[0, 45]], [[0, 45], [80, 60.5]]].map(widthsProblem), [null, null, null, null])
check('set in a new spot, and again in the same', [withWidthAt([[0, 40]], 100, 60), withWidthAt([[0, 40], [100, 60]], 102, 70)], [[[0, 40], [100, 60]], [[0, 40], [102, 70]]])
check('taken out, but never the last', [withoutWidthAt([[0, 40], [100, 60]], 90), withoutWidthAt([[0, 40]], 0)], [[[0, 40]], [[0, 40]]])
check('all of it wider, its shape kept', withWidestAs([[0, 20], [100, 40]], 80), [[0, 40], [100, 80]])
check('the river as laid: 45 blocks between its banks', waterAreas(straight, [[0, 45]], null).done.map((w) => [ring(w.ring), w.left.at(0), w.right.at(-1)]), [[9000, [0, -22.5], [200, 22.5]]])
const works = waterAreas(straight, [[0, 40]], [[0, 50], [120, 200]])
check('dug and still to dig, side by side with nothing between', [works.done.map((w) => ring(w.ring)), works.open.map((w) => ring(w.ring))], [[2000, 3200], [2800]])
check('widening, the whole of it adds up', Math.round(ring(waterAreas(straight, [[0, 20], [200, 60]], null).done[0].ring) / 100), 80)
// A river widening through sharp bends, cut into stretches: each begins just where the one before ends, and together they're the whole of it.
const bends: Point[] = [[0, 0], [45, -22], [90, -62], [150, -97], [230, -87], [310, -112], [390, -157], [480, -142], [570, -172]]
const winding = roadCourse(bends, 'curved')
const wide: [number, number][] = [[0, 45], [200, 45], [300, 70], [400, 38], [520, 90], [600, 55]]
const spots = [30, 185, 330, 440]
const cut = waterAreas(winding, wide, [[30, 185], [330, 440]])
const pieces = [...cut.done, ...cut.open].sort((a, b) => a.from - b.from)
const total = ring(waterAreas(winding, wide, null).done[0].ring)
check('through bends: every stretch in its place', pieces.map(({ from }) => from), [0, ...spots])
check('each shares its edge with the next', pieces.slice(1).map((piece, i) => JSON.stringify([piece.left[0], piece.right[0]]) === JSON.stringify([pieces[i].left.at(-1), pieces[i].right.at(-1)])), [true, true, true, true])
check('and nothing is lost or doubled between them', Math.abs(pieces.reduce((sum, piece) => sum + ring(piece.ring), 0) - total) < total / 500, true)
check('its width stays where it was on the ground', widthsOnGround([[0, 30], [150, 80]], laid(straight), laid([[-100, 0], [0, 0], [200, 0]])), [[100, 30], [250, 80]])
check('and turned about', widthsOnGround([[0, 30], [150, 80]], laid(straight), laid([[200, 0], [0, 0]])), [[50, 80], [200, 30]])
check('a river that may go on isn’t finished by its last gap closing', [settled([[0, 100]], 100, true), settled([[0, 100]], 100)], [[[0, 100]], null])

// The points of a long river in the editor: 60 of them, 10 blocks apart.
const long: Point[] = Array.from({ length: 60 }, (_, i) => [i * 10, 0])
const page = (ppb: number, from = -1e4, to = 1e4) => ({ project: ([x, z]: Point): [number, number] => [x * ppb, z * ppb], bounds: { minX: from, maxX: to, minZ: -100, maxZ: 100 } })
const shown = (room: ReturnType<typeof roomFor>) => [room.handles.size, room.dots.length, room.pluses.size]
check('a line of few points shows them all, however far out', shown(roomFor(long.slice(0, FEW_POINTS), page(0.1))), [40, 0, 40])
// A pair for the way back to the start too, which only an outline has.
check('close in, each point of a long one has its handle, and each pair its “+”', shown(roomFor(long, page(8))), [60, 0, 60])
check('further out there’s a handle where there’s room, a dot for the rest', shown(roomFor(long, page(1))), [30, 30, 1])
check('its two ends always have theirs', [1, 0.3, 0.05].map((ppb) => [0, 59].map((i) => roomFor(long, page(ppb)).handles.has(i))), [[true, true], [true, true], [true, true]])
check('nothing off the page', [...roomFor(long, page(8, 95, 135)).handles], [10, 11, 12, 13])
check('the one in hand stays, whatever the room', [roomFor(long, page(1)).handles.has(1), roomFor(long, page(1), [1, null]).handles.has(1)], [false, true])
// Where wide rivers meet (src/maps/confluence.ts): one surface, shared out once, with no bank inside another river.
const riverOf = (line: Point[], widths: [number, number][], built: Stretch[] | null = null, shape: 'straight' | 'curved' = 'straight'): River => {
  const course = roadCourse(line, shape)
  const { done, open } = waterAreas(course, widths, built)
  return { done, open, whole: waterAreas(course, widths, null).done[0].ring, ends: [course[0], course[course.length - 1]], widest: Math.max(...widths.map(([, blocks]) => blocks)) }
}
/** Over a grid of spots: how many are water of more or fewer rivers than the one they should be, and how many bank points lie inside another river. */
const sane = (rivers: River[]) => {
  const joined = confluences(rivers)
  const all = rivers.flatMap((river) => river.whole)
  const [xs, zs] = [all.map(([x]) => x), all.map(([, z]) => z)]
  let wrong = 0
  for (let x = Math.min(...xs) + 0.37; x < Math.max(...xs); x += 3.1)
    for (let z = Math.min(...zs) + 0.41; z < Math.max(...zs); z += 3.3) {
      const within = rivers.filter((river) => sideOf([x, z], river.whole) === 'in').length
      if (rivers.some((river) => sideOf([x, z], river.whole) === 'on')) continue
      if (riverAt(rivers, joined, [x, z]).length !== Math.min(1, within)) wrong++
    }
  const inside = joined.flatMap((join, i) =>
    join.banks.flatMap((bank) => bank.points.slice(1, -1).filter((point) => !bank.edge && rivers.some((river, j) => j !== i && sideOf(point, river.whole) === 'in'))),
  ).length
  return { wrong, inside, joined }
}
const main = riverOf([[0, 0], [400, 0]], [[0, 40]])
const feeder = (built: Stretch[] | null = null, wide = 20) => riverOf([[200, 0], [200, 200]], [[0, wide]], built)
const tee = sane([main, feeder()])
check('a river running into another: the ground shared out once, no bank inside the other', [tee.wrong, tee.inside], [0, 0])
check('the one run into has the water; the other gives way, and has the two corners of its mouth', [tee.joined.map((join) => join.over), tee.joined.map((join) => join.fillets.length)], [[[], [0]], [0, 2]])
check('its bank is open across the mouth, and stops short of the corners', tee.joined[0].banks.map((bank) => [bank.points[0], bank.points.at(-1)]).filter(([from]) => from![1] > 0), [[[0, 20], [184, 20]], [[216, 20], [400, 20]]])
check('water in the corners where both have water', tee.joined[1].fillets.map((fillet) => fillet.state), ['done', 'done'])
const dryFeeder = sane([main, feeder([])])
check('water against a bed still dry: the water keeps its bank across the mouth, the corners are dry', [dryFeeder.joined[0].banks.filter((bank) => bank.edge).map((bank) => [bank.points[0], bank.points.at(-1)]), dryFeeder.joined[1].fillets.map((fillet) => fillet.state), dryFeeder.wrong], [[[[190, 20], [210, 20]]], ['open', 'open'], 0])
const dryMain = sane([riverOf([[0, 0], [400, 0]], [[0, 40]], []), feeder()])
check('and water running into a dry bed stops at its bank', [dryMain.joined[0].banks.filter((bank) => bank.edge).length, dryMain.joined[1].over, dryMain.wrong], [1, [0], 0])
const cross = sane([main, riverOf([[150, -150], [150, 150]], [[0, 60]])])
check('two that cross: the wider has the water, four corners, nothing doubled', [cross.joined.map((join) => join.over), cross.joined.reduce((sum, join) => sum + join.fillets.length, 0), cross.wrong, cross.inside], [[[1], []], 4, 0, 0])
const narrow = sane([riverOf([[0, 0], [400, 0]], [[0, 50]]), riverOf([[220, 0], [300, 160]], [[0, 13]])])
check('a narrow one into a wide one', [narrow.joined[1].over, narrow.joined[1].fillets.length, narrow.wrong, narrow.inside], [[0], 2, 0, 0])
const sharp = sane([main, riverOf([[60, 70], [300, 0]], [[0, 30]])])
check('two nearly side by side, meeting at a sharp angle', [sharp.joined[1].over, sharp.joined[1].fillets.length, sharp.wrong, sharp.inside], [[0], 2, 0, 0])
const same = sane([main, main])
check('two on one line are one river: the first keeps its banks, the other has none', [same.joined.map((join) => join.banks.length), same.joined.map((join) => join.over), same.wrong], [[2, 0], [[], [0]], 0])
const touching = sane([main, riverOf([[0, 40], [400, 40]], [[0, 40]])])
check('two side by side, bank on bank', [touching.wrong, touching.inside], [0, 0])
const loop = sane([riverOf([[0, 0], [300, 0], [300, 200], [150, 200], [150, -150]], [[0, 30]]), feeder(null, 30)])
check('one that crosses itself, and another through it', [loop.wrong, loop.inside], [0, 0])
const three = sane([main, feeder(), riverOf([[100, 120], [300, 120]], [[0, 24]], [])])
check('three that meet still share it out once', [three.wrong, three.inside], [0, 0])
check('one alone is as it was laid', confluences([main]).map((join) => [join.over, join.banks.length, join.fillets.length]), [[[], 2, 0]])

console.log(failed ? `\n${failed} failed` : '\nall ok')
process.exit(failed ? 1 : 0)
