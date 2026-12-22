/**
 * Whose town something on the map is in, and where a reader may draw
 * (src/maps/homes.ts): Azania's towns and towns abroad alike.
 *
 *   pnpm test:homes
 */
import type { Abroad, AbroadTown } from '../src/maps/abroad'
import type { MapRights, MapTown } from '../src/maps/data'
import type { Outline } from '../src/maps/geo'
import { groundsOf, homesOf, isAzanias, isMayorOf, startIn, townOf, wayAbroad, withinGrounds } from '../src/maps/homes'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

/** A square of claims, `size` blocks across, from its north-western corner. */
const square = (x: number, z: number, size: number): Outline => ({ x: [x, x + size, x + size, x], z: [z, z, z + size, z + size] })
const boundsAt = (x: number, z: number, size: number) => ({ minX: x, minZ: z, maxX: x + size, maxZ: z + size })

// Only what homes.ts reads of a town.
const ours = { id: 7, townyId: 'aa', slug: 'our_town', name: 'Our_Town', kind: 'town', ruler: 'Mayor', names: ['Mayor', 'Baker'], claims: [square(0, 0, 160)], home: [80, 80], bounds: boundsAt(0, 0, 160), parts: [] } as unknown as MapTown
const far = { id: 'bb', slug: 'far_town', name: 'Far_Town', kind: 'town', ruler: 'Chief', people: ['Chief', 'Smith'], claims: [square(5000, 0, 32)], home: [5016, 16], bounds: boundsAt(5000, 0, 32), parts: [], publicSpawn: true } as unknown as AbroadTown
const site = { ...far, id: 'cc', slug: 'quarry', kind: 'quarry', ruler: 'Smith' } as unknown as AbroadTown
const world = { towns: [far, site], byId: new Map(), reading: { towns: [far, site] } } as unknown as Abroad
const data = { towns: [ours] }
const rights = (more: Partial<MapRights>): MapRights => ({ actsAs: [], towns: [], nation: false, anywhere: false, ...more }) as MapRights

check(townOf({ town: 7, townKey: null }, data, null)?.name === 'Our Town', 'one of Azania’s towns is known before the world comes')
check(townOf({ town: null, townKey: 'bb' }, data, null) === undefined, 'a town abroad can’t be told until it does')
check(townOf({ town: null, townKey: 'bb' }, data, world)?.href === '/maps/abroad/far_town', 'then it’s found, with its page')
check(townOf({ town: null, townKey: 'zz' }, data, world) === null && townOf({ town: null, townKey: null }, data, world) === null, 'none for a fallen town, or for no town')
check(isAzanias({ town: 7, townKey: 'aa' }) && isAzanias({ town: null, townKey: null }) && !isAzanias({ town: null, townKey: 'bb' }), 'Azania’s own is what lies in its towns, or in none')

const smith = rights({ actsAs: ['smith'] })
const homes = homesOf(smith, data, world)
check(homes.length === 1 && homes[0].slug === 'far_town', 'a resident abroad lives in their town, in any case, and in no quarry')
check(homesOf(rights({ actsAs: ['Baker'] }), data, null)[0]?.id === 7, 'a resident of Azania in theirs')
check(homesOf(rights({}), data, world).length === 0, 'a visitor in none')
check(!isMayorOf(smith, homes[0]) && isMayorOf(rights({ actsAs: ['Chief'] }), homes[0]), 'its mayor is the one the game names')

const grounds = groundsOf(smith, data, homes)
check(withinGrounds([[5010, 10]], grounds) && !withinGrounds([[80, 80]], grounds), 'they draw inside their own town’s claims alone')
const both = groundsOf(rights({ towns: [7] }), data, homes)
check(!withinGrounds([[80, 80], [5010, 10]], both), 'a road lies wholly in one town')
check(groundsOf(rights({ anywhere: true }), data, []) === null && withinGrounds([[9999, 9999]], null), 'the world rank draws anywhere')
check(!withinGrounds([[80, 80]], groundsOf(rights({}), data, [])), 'someone with no town, nowhere')

const small = startIn(homes[0])
check(small !== null && 'centre' in small && small.zoom === 1, 'a town of a chunk or two is opened close at its home')
const whole = startIn(townOf({ town: 7, townKey: null }, data, null)!)
check(whole !== null && 'bounds' in whole, 'a larger one is framed whole')
check(wayAbroad({ town: null, townKey: 'bb' }, [5020, 20], world)?.town.name === 'Far_Town' && wayAbroad({ town: 7, townKey: 'aa' }, [80, 80], world) === undefined, 'the way to a spot abroad is from the town’s own spawn')

if (failed) {
  console.error('\nSome checks failed.')
  process.exit(1)
}
console.log('\nAll checks passed.')
