/**
 * Which places show at a zoom (src/maps/crowd.ts), checked without a
 * browser: no pin on another, none lost by zooming in, the foremost
 * keeping its room, and what's picked always there; on a made-up crowd,
 * and how long two thousand take.
 *
 *   pnpm test:crowd
 */
import { ALL_FROM, EVENT, EVENT_OFF, eventScale, PIN, partFrom, pinScale, PLACES_FROM, pointedAt, showing, standings, weight, type Before } from '../src/maps/crowd'
import type { MapPlace } from '../src/maps/data'
import type { Point } from '../src/maps/geo'
import { pixelsPerBlock } from '../src/maps/palette'
import { PLACE_CATEGORIES, type PlaceCategory } from '../src/maps/registry'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

/** The same numbers every run. */
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const KINDS = Object.keys(PLACE_CATEGORIES) as PlaceCategory[]
const place = (id: number, point: Point, more: Partial<MapPlace> = {}): MapPlace =>
  ({ id, name: `Place ${id}`, category: 'shop', point, photos: [], description: null, outline: null, ...more }) as unknown as MapPlace
const scattered = (count: number, across: number, first = 1): MapPlace[] =>
  Array.from({ length: count }, (_, i) =>
    place(first + i, [Math.round(random() * across), Math.round(random() * across)], {
      category: KINDS[Math.floor(random() * KINDS.length)],
      description: random() < 0.5 ? 'Something' : null,
    }),
  )

const shownAt = (places: MapPlace[], zoom: number, before?: Before) => showing(places, places, before).filter(({ from }) => from <= zoom)
/** Where a pin stands on the page. */
const spot = ({ place: { point }, off }: ReturnType<typeof showing>[number], zoom: number): Point => {
  const ppb = pixelsPerBlock(zoom)
  return [point[0] * ppb + (zoom >= ALL_FROM ? off[0] : 0), point[1] * ppb + (zoom >= ALL_FROM ? off[1] : 0)]
}
const ZOOMS = Array.from({ length: 141 }, (_, i) => -4 + i * 0.05)

/** How many pairs of pins lie on each other over all the zooms. */
function overlaps(places: MapPlace[], before?: Before): number {
  let count = 0
  for (const zoom of ZOOMS) {
    const pins = shownAt(places, zoom, before).map((shown) => spot(shown, zoom))
    const need = 2 * (PIN + 0.75) * pinScale(zoom)
    for (let i = 0; i < pins.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(pins[i][0] - pins[j][0], pins[i][1] - pins[j][1]) < need) count++
  }
  return count
}
/** Whether zooming in ever loses one. */
function drops(places: MapPlace[], before?: Before): boolean {
  let last = new Set<number>()
  for (const zoom of ZOOMS) {
    const now = new Set(shownAt(places, zoom, before).map((shown) => shown.place.id))
    for (const id of last) if (!now.has(id)) return true
    last = now
  }
  return false
}

// Two pins: apart from the zoom at which they are, at every size.
for (const blocks of [1, 5, 9, 16, 25, 40]) {
  const zoom = partFrom(blocks, 0)
  const clear = (z: number) => blocks * pixelsPerBlock(z) >= 2 * (PIN + 0.75) * pinScale(z)
  check(clear(zoom + 0.001) && ZOOMS.filter((z) => z > zoom).every(clear), `${blocks} blocks apart, clear from ${zoom.toFixed(2)} for good`)
}
check(partFrom(0, 0) === Infinity, 'on one block they never part')

// A crowd: a town of forty, some on one block.
const town = [...scattered(34, 120), ...Array.from({ length: 6 }, (_, i) => place(100 + i, [60, 60], { category: 'cafe' }))]
check(overlaps(town) === 0, 'no pin lies on another at any zoom')
check(!drops(town), 'zooming in never loses one')
check(shownAt(town, ALL_FROM).length === town.length, 'close in, every place shows, six on one block too')
check(shownAt(town, PLACES_FROM - 0.01).length === 0 && shownAt(town, PLACES_FROM).length > 0, 'far out, none at all')
const ranked = standings(town).ordered
check(ranked.every((each, i) => !i || weight(ranked[i - 1]) >= weight(each)), 'the weightier before the lighter')
check(standings(town).of.get(ranked[0].id)!.from === PLACES_FROM, 'the foremost shows from the first')
check(standings(town) === standings(town), 'worked out once per list')
const again = standings([...town].reverse())
check([...standings(town).of].every(([id, { from, off }]) => again.of.get(id)!.from === from && again.of.get(id)!.off.join() === off.join()), 'the same whatever order the places come in')
const half = town.slice(0, 20)
check(showing(half, town).every(({ place: { id }, from }) => from === standings(town).of.get(id)!.from), 'and whichever of them are drawn')

// Three in a row, the middle one held back by the first: the third isn't held by one that isn't there.
const row = [place(1, [0, 0], { category: 'townhall' }), place(2, [2, 0]), place(3, [12, 0], { category: 'farm' })]
const of = standings(row).of
check(of.get(3)!.from === partFrom(12, 0) && of.get(2)!.from === ALL_FROM, 'one that comes later still isn’t in the way')

// What's picked is there from the start, and those it covers give way.
const last = ranked[ranked.length - 1]
const picked = { picked: new Set([last.id]) }
check(ZOOMS.every((zoom) => shownAt(town, zoom, picked).some((shown) => shown.place.id === last.id)), 'the place open shows at every zoom')
check(overlaps(town, picked) === 0 && !drops(town, picked), 'the rest give way to it, and still none is lost going in')

// An event's mark and another place's pin.
const events = { events: [{ point: [40, 45] as Point, place: null }, { point: town[3].point, place: town[3].id }] }
const clash = ZOOMS.filter((zoom) => zoom < ALL_FROM).some((zoom) =>
  shownAt(town, zoom, events).some((shown) => {
    const [x, y] = spot(shown, zoom)
    return events.events.some(({ point, place: at }) => {
      if (at === shown.place.id || Math.hypot(point[0] - shown.place.point[0], point[1] - shown.place.point[1]) < 3) return false
      const ex = point[0] * pixelsPerBlock(zoom) + EVENT_OFF[0] * eventScale(zoom)
      const ey = point[1] * pixelsPerBlock(zoom) + EVENT_OFF[1] * eventScale(zoom)
      return Math.hypot(ex - x, ey - y) < PIN * pinScale(zoom) + EVENT * eventScale(zoom)
    })
  }),
)
check(!clash && !drops(town, events), 'no pin lies on an event’s mark before every place shows, and none is lost going in')

// A view's highlights.
const about = pointedAt(row, [
  { kind: 'pin', at: [13, 2], ink: 'red' },
  { kind: 'area', points: [[-5, -5], [5, -5], [5, 5], [-5, 5]], ink: 'red' },
  { kind: 'text', at: [90, 90], ink: 'red', text: 'Far off' },
])
check(about.size === 2 && about.has(3) && about.has(1), 'a highlight is about the place at its pin, and the foremost in its area')

// Two thousand.
const time = (what: string, limit: number, run: () => void) => {
  run()
  const began = performance.now()
  for (let i = 0; i < 5; i++) run()
  const took = (performance.now() - began) / 5
  check(took < limit, `${what}: ${took.toFixed(1)} ms`)
}
const spread = Array.from({ length: 50 }, (_, t) => scattered(40, 150, t * 40 + 1).map((each) => ({ ...each, point: [each.point[0] + (t % 10) * 900, each.point[1] + Math.floor(t / 10) * 900] as Point }))).flat()
check(overlaps(spread.slice(0, 400)) === 0 && !drops(spread), 'the same over fifty towns')
time('2,000 places in fifty towns, their standings', 60, () => standings([...spread]))
time('2,000 in one dense town', 150, () => standings([...scattered(2000, 700)]))
time('2,000 on one block', 150, () => standings(Array.from({ length: 2000 }, (_, i) => place(i + 1, [0, 0]))))
time('which show, per drawing, with a place open and thirty events', 12, () => showing(spread, spread, { picked: new Set([5]), events: spread.slice(0, 30).map(({ point }) => ({ point, place: null })) }))

console.log(failed ? 'Some checks failed.' : 'All checks passed.')
process.exit(failed ? 1 : 0)
