/**
 * Which nations reach a town, and which towns a nation reaches
 * (src/maps/reach.ts).
 *
 *   pnpm test:reach
 */
import { isWithin, reachedFrom, reachOnto, reachOver, seatOf, withinReach } from '../src/maps/reach'
import { CAPITAL_WAR_RADIUS, type World } from '../src/maps/world'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

const R = CAPITAL_WAR_RADIUS
const nation = (name: string, x: number | null) => ({ name, colour: null, capital: x === null ? null : { town: `${name}_City`, home: [x, 0] } })
const town = (name: string, of: string | null, x: number | null, kind = 'town') => ({ name, nation: of, kind, home: x === null ? null : [x, 0] })
const world = {
  nations: [nation('Near_Land', 100), nation('Home', 0), nation('Wall', R), nation('Past', R + 1), nation('Lost', null)],
  towns: [
    town('Home_City', 'Home', 0),
    town('A', 'Near_Land', 100),
    town('B', 'Wall', R),
    town('C', 'Past', R + 1),
    town('Mine', 'Near_Land', 50, 'quarry'),
    town('Free', null, 10),
    town('Ship', null, 10, 'trading'),
    town('Nowhere', 'Near_Land', null),
  ],
} as unknown as World

const names = (seats: { nation: string }[]) => seats.map((seat) => seat.nation).join()

check(isWithin(R) && !isWithin(R + 0.001), 'the wall itself is within reach, a hair past it isn’t')
check(names(reachedFrom(world, [0, 0], null)) === 'Home,Near_Land,Wall', 'a town of no nation: every capital that reaches it, nearest first')
check(names(reachedFrom(world, [0, 0], 'home')) === 'Near_Land,Wall', 'its own nation isn’t among them, however it’s spelt')
check(reachedFrom(world, [0, 9 * R], null).length === 0, 'none, far from them all')
check(seatOf(world, 'near land')?.town === 'Near_Land_City', 'a nation’s capital, spelt with a space')
check(seatOf(world, 'Lost') === null && seatOf(world, 'Unheard_Of') === null && seatOf(world, null) === null, 'no capital, no such nation, no nation: no reach')

const home = seatOf(world, 'Home')!
const over = reachOver(world, home)
check(over.towns === 2 && over.sites === 1 && over.nations === 2, 'others’ towns and sites within reach, and of how many nations; its own and one with no home block left out')
check(over.free === 1, 'the towns of no nation apart, the server’s own places not at all')
check(withinReach(home, [{ home: null }, { home: [R, 0] }, { home: [R, 1] }]).length === 1, 'of some towns, only those within')

const onto = reachOnto(world, 'Near_Land', [{ home: [100, 0] }, { home: [R + 101, 0] }, { home: null }])
check(onto.map(({ seat, reached }) => `${seat.nation} ${reached}`).join() === 'Past 2,Wall 2,Home 1', 'who reaches a nation’s towns, the most first, itself left out')

if (failed) process.exit(1)
