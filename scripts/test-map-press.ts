/**
 * What a press on the map catches (src/maps/press.ts), checked without a
 * browser: the room round a pin, a dot and a name, and who has the press
 * where two have room.
 *
 *   pnpm test:map-press
 */
import { PRESS_ROOM, pressed, type PressTarget } from '../src/maps/press'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

const { mouse, touch } = PRESS_ROOM
const pin = (pick: string, x: number, y = 0, r = 12): PressTarget<string> => ({ pick, mark: { x, y, r } })

const one = [pin('cafe', 0)]
check(pressed(one, 0, 15, mouse) === 'cafe' && pressed(one, 0, 18, mouse) === null, 'a near miss with a mouse has the pin, a wide one the ground')
check(pressed(one, 0, 21, touch) === 'cafe' && pressed(one, 0, 24, touch) === null, 'a finger has more room')
check(pressed([pin('dot', 0, 0, 2.5)], 15, 0, mouse) === 'dot', 'a small dot has as much room as a pin')
check(pressed([pin('siege', 0, 0, 21)], 24, 0, mouse) === 'siege', 'a large mark is never without room')

const two = [pin('left', 0), pin('right', 20)]
check(pressed(two, 9, 0, touch) === 'left' && pressed(two, 11, 0, touch) === 'right', 'between two pins the nearer has it')
check(pressed([...two].reverse(), 9, 0, touch) === 'left', 'whichever was drawn last')
check(pressed([pin('near', 0), pin('far', 40)], 18, 0, touch) === 'near', 'and in the room between them')

const town: PressTarget<string> = { pick: 'town', mark: { x: 0, y: 0, r: 5 }, name: { x: -30, y: -30, width: 60, height: 16 } }
check(pressed([town], -25, -20, mouse) === 'town' && pressed([town], -33, -20, mouse) === 'town', 'a town has its name, and room round it')
check(pressed([town], -45, 20, touch) === null, 'and not the land about it')
check(pressed([town, pin('cafe', 40, -20)], 26, -20, touch) === 'town', 'a press on a name is the name’s, though a pin has room there')
check(pressed([town, pin('cafe', 40, -20)], 29, -20, touch) === 'cafe' , 'on the pin, the pin’s')

const nation: PressTarget<string> = { pick: 'nation', name: { x: -100, y: -10, width: 200, height: 20 }, exact: true }
check(pressed([nation], 80, 0, mouse) === 'nation' && pressed([nation], 80, 12, touch) === null, 'a nation’s name is its box and no more')
check(pressed([nation, pin('speck', 50, 0, 2.3)], 54, 0, mouse) === 'speck' && pressed([nation, pin('speck', 50, 0, 2.3)], 62, 0, mouse) === 'nation', 'a speck under it is had by pressing the speck')
check(pressed([], 0, 0, touch) === null, 'nothing there, nothing pressed')

if (failed) {
  console.log('\nSome checks failed.')
  process.exit(1)
}
console.log('\nAll checks passed.')
