/**
 * The way to a spot (src/maps/spawn.ts), checked without a browser: a spot
 * in a town's claims is reached from that town's own spawn, its home block
 * or the outpost's spawn, private or not, unless another spawn is nearer;
 * anywhere else, the nearest town's, a public one preferred within reason.
 * The towns are Azania's as the map had them in December 2026.
 *
 *   pnpm test:spawn
 */
import { mapTown, type MapTown } from '../src/maps/data'
import type { Outline, Point } from '../src/maps/geo'
import { routeFrom, spawnRoute } from '../src/maps/spawn'
import type { Town } from '../src/payload-types'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

/** A claim of whole chunks, from chunk (cx, cz), w × h chunks. */
const chunks = (cx: number, cz: number, w = 1, h = 1): Outline => {
  const [x0, z0, x1, z1] = [cx * 16, cz * 16, (cx + w) * 16, (cz + h) * 16]
  return { x: [x0, x1, x1, x0], z: [z0, z0, z1, z1] }
}
/** A few chunks about a home block, for a town whose outline doesn't matter here. */
const about = ([x, z]: Point, r = 2): Outline => chunks(Math.floor(x / 16) - r, Math.floor(z / 16) - r, r * 2 + 1, r * 2 + 1)

let ids = 0
/** A town as the database stores it, made into the map's town the way the map makes it. */
const town = (
  name: string,
  home: Point | null,
  publicSpawn: boolean | null,
  claims: Outline[],
  outposts: { at: Point; name: string | null }[] = [],
  kind: MapTown['kind'] = 'town',
): MapTown =>
  mapTown({
    id: ++ids,
    name,
    slug: name.toLowerCase(),
    townyId: null,
    kind,
    publicSpawn,
    home: home ? { x: home[0], y: 64, z: home[1] } : null,
    claims,
    outposts,
    updatedAt: '',
    createdAt: '',
  } as unknown as Town)

// New Patown's claims and Argentina's town itself, as the map has them; the rest only matter by their home blocks.
const newPatown = town('New_Patown', [4856, 6008], false, [
  {
    x: [4576, 4688, 4688, 4704, 4704, 4720, 4720, 4752, 4752, 4768, 4768, 4880, 4880, 4912, 4912, 4864, 4864, 4800, 4800, 4624, 4624, 4576],
    z: [5984, 5984, 6000, 6000, 5968, 5968, 5952, 5952, 5888, 5888, 5840, 5840, 5952, 5952, 6064, 6064, 6096, 6096, 6128, 6128, 6096, 6096],
  },
])
const argentina = town(
  'Argentina',
  [4328, 5848],
  true,
  [{ x: [4304, 4336, 4336, 4304], z: [5840, 5840, 5856, 5856] }, about([-13384, 8488], 8)],
  [{ at: [-13384, 8488], name: null }],
)
const patown = town('Patown', [4264, 6152], true, [about([4264, 6152], 8), chunks(-950, 100, 20, 10)], [{ at: [-15144, 1688], name: null }])
const bloemfontein = town('Bloemfontein', [5352, 5960], true, [about([5352, 5960])])
const azania = [argentina, bloemfontein, newPatown, patown]

// The case reported: the Embassy of Greater China, in New Patown, 68 blocks from its home block.
const embassy: Point = [4799, 6045]
{
  const route = spawnRoute(embassy, azania)
  check(
    route?.town.name === 'New_Patown',
    `a place in New Patown is reached from New Patown's spawn, not Argentina's 510 blocks off (${route?.command}, ${route?.then})`,
  )
  check(route?.command === '/t spawn New_Patown' && route.then === 'then 70 blocks south-west', `and the walk from its home block (${route?.then})`)
  check(route?.publicSpawn === false && route.outpost === null, 'its spawn is private, and the route says so')
  // Whichever order the towns come in.
  check(spawnRoute(embassy, [...azania].reverse())?.town.name === 'New_Patown', 'in any order')
}

// Out in the wild, a public spawn is still preferred within reason: east of New Patown, Bloemfontein's.
{
  const wild: Point = [4950, 6000]
  const route = spawnRoute(wild, azania)
  check(
    route?.town.name === 'Bloemfontein' && route.publicSpawn === true,
    `beside New Patown but outside its claims, the public spawn 400 blocks off over its private one 95 off (${route?.command}, ${route?.then})`,
  )
  // Too far for that: the private spawn, said to be.
  const far = town('Far', [9000, 9000], true, [about([9000, 9000])])
  const near = spawnRoute(wild, [newPatown, far])
  check(near?.town.name === 'New_Patown' && near.publicSpawn === false, 'with no public spawn within reason, the nearest private one, said to be')
}

// A spot in a town's claims nearer another town's spawn than its own: the nearer.
{
  const big = town('Big', [0, 0], true, [chunks(-10, -10, 80, 20)])
  const neighbour = town('Neighbour', [1200, 40], true, [about([1200, 40])])
  const edge: Point = [1150, 40]
  check(spawnRoute(edge, [big, neighbour])?.town.name === 'Neighbour', 'a spot at the far edge of a town, by a neighbour’s spawn: the neighbour’s')
  check(spawnRoute([100, 40], [big, neighbour])?.town.name === 'Big', 'and in the middle of it, its own')
}

// The town's status doesn't pass its spawn over: a private town's spot, with a public spawn just beyond.
{
  const closed = town('Closed', [0, 0], false, [chunks(-20, -20, 40, 40)])
  const open = town('Open', [400, 0], true, [about([400, 0])])
  const route = spawnRoute([150, 0], [closed, open])
  check(route?.town.name === 'Closed' && route.then === 'then 150 blocks east', 'in a private town’s claims, its own spawn while the public one is further')
  check(spawnRoute([300, 0], [closed, open])?.town.name === 'Open', 'and, still in its claims, the public one once that is nearer')
}

// A spot in an outpost: the outpost's spawn (`/t outpost`), which only the town's residents can use.
{
  const station: Point = [-15117, 1753]
  const route = spawnRoute(station, azania)
  check(
    route?.town.name === 'Patown' && route.command === '/t outpost 1' && route.then === 'then 70 blocks south-east',
    `Patown Central Station, in Patown's outpost, from the outpost's spawn, not a walk of 19,000 blocks (${route?.command}, ${route?.then})`,
  )
  check(route?.publicSpawn === false && route.outpost?.number === 1, 'for residents only, though Patown’s own spawn is public')

  // Towny numbers outposts in its order; the map's names are only names. Two in one outpost: the nearer.
  const noswyn = town(
    'Noswyn',
    [40, 40],
    true,
    [chunks(0, 0, 10, 10), chunks(2000, 0, 6, 6), chunks(-2000, 0, 6, 6)],
    [
      { at: [32010, 10], name: 'Calais' },
      { at: [-31990, 10], name: null },
      { at: [-31910, 80], name: null },
    ],
  )
  const calais = spawnRoute([32050, 50], [noswyn])
  check(calais?.command === '/t outpost 1' && calais.outpost?.name === 'Calais', `a named outpost by its number (${calais?.command})`)
  const west = spawnRoute([-31915, 85], [noswyn])
  check(west?.command === '/t outpost 3' && west.then === null, `of two spawns in one outpost, the nearer (${west?.command}, ${west?.then})`)
  // An outpost spawn the map has lost track of: no number to give, so not that way.
  const lost = spawnRoute([32050, 50], [{ ...noswyn, outposts: [] }])
  check(lost?.command === '/t spawn Noswyn', 'an outpost whose spawn isn’t listed is no way there')
}

// What has no spawn of its own is reached as before.
{
  // Detached claims: neither the town nor an outpost.
  const scattered = town('Scattered', [0, 0], false, [chunks(0, 0, 2, 2), chunks(100, 100, 2, 2)])
  const open = town('Open', [1900, 1900], true, [about([1900, 1900])])
  check(scattered.parts.map((part) => part.role).join() === 'main,detached', 'a town with claims detached')
  check(spawnRoute([1610, 1610], [scattered, open])?.town.name === 'Open', 'a spot in its detached claims: the nearest town, as anywhere')
  // A site the server runs is nobody's spawn, even inside its own claims.
  const quarry = town('Africa_Quarry', [5000, 5000], null, [about([5000, 5000])], [], 'quarry')
  check(spawnRoute([5000, 5000], [quarry, open])?.town.name === 'Open', 'a site’s claims: the nearest town’s spawn')
  // A town given without its claims (as abroad does) is its home block alone.
  const bare = { name: newPatown.name, home: newPatown.home, publicSpawn: newPatown.publicSpawn }
  const others = [argentina, patown, bloemfontein].map(({ name, home, publicSpawn }) => ({ name, home, publicSpawn }))
  check(spawnRoute(embassy, [bare, ...others])?.town.name === 'Argentina', 'without claims, the public preference stands as it was')
  check(spawnRoute(embassy, []) === null, 'and with no towns, no way')
}

// A town's own line: its own spawn, the walk from it to where the reader is looking.
{
  const own = routeFrom(newPatown, newPatown.home!)
  check(own.command === '/t spawn New_Patown' && own.distance === 0 && own.then === null && own.outpost === null, 'a town’s own spawn, no walk')
  const away = routeFrom({ name: 'Homeless', home: null, publicSpawn: true }, [10, 10])
  check(away.distance === 0 && away.direction === null, 'a town with no home on the map: the command alone')
}

if (failed) {
  console.log('\nSome checks failed.')
  process.exit(1)
}
console.log('\nAll checks passed.')
