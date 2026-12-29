/**
 * What the site makes of a Rulercraft map that has lost its markers
 * (src/lib/knownMarkers.ts): towns' homes, capitals, outposts and the
 * server's trading posts as last known, for as long as they hold.
 *
 *   pnpm test:markers                      the checks
 *   pnpm test:markers path/to/markers.json and a copy of the map's marker file
 */
import { readFileSync } from 'node:fs'

import { townsOf, type MarkerFile } from '../src/lib/dynmap'
import known from '../src/lib/known-markers.json'
import { KNOWN_PLACES, markersLost, type KnownMarkers } from '../src/lib/knownMarkers'
import { townsMark } from '../src/lib/towns'
import { warOf, worldOf } from '../src/lib/world'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

const { towns } = known as unknown as KnownMarkers
const [capitalId, capital] = Object.entries(towns).find(([, town]) => town.capitalOf)!
const [outpostsId, withOutposts] = Object.entries(towns).find(([, town]) => town.outposts?.length)!
check(Object.keys(towns).length > 300 && KNOWN_PLACES.filter(({ icon }) => icon === 'trading').length > 50, 'the towns and the trading posts are kept')

/** Land around a point, as Towny's Dynmap integration writes a town's. */
const land = ([x, z]: [number, number], name: string, id: string, nation = 'Northland', ruler = 'Mayor1') => ({
  label: name,
  desc: [
    `<div><p><span>&#x1f3f0; <a href="#">${name}</a></span></p><hr /><p><span>&#x1f38c; <a href="#">${nation}</a></span></p><hr />`,
    `<p><span>&#x1f451; Ruler:</span></p><img src="x.png" /> <span>${ruler}</span><hr />`,
    `<p><span>&#x1f465; Residents:</span> 1<br /></p><span>${ruler}</span>ID ${id}</div>`,
  ].join(''),
  x: [x - 40, x + 40, x + 40, x - 40],
  z: [z - 40, z - 40, z + 40, z + 40],
})
const uuid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const others = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`n${i}__0`, land([i * 500, 90_000], `Newtown${i}`, uuid(i))]))
const mapOf = (areas: Record<string, ReturnType<typeof land>>, markers = {}): MarkerFile => ({ timestamp: 1, sets: { 'towny.markerset': { areas: { ...others, ...areas }, markers }, 'siegewar.markerset': { markers: {} }, markers: { markers: {} } } })
const at = ([x, , z]: [number, number, number]): [number, number] => [x, z]

const lost = mapOf({
  a: land(at(capital.home), 'Renamed', capitalId, capital.capitalOf),
  b: land(at(withOutposts.home), 'Reaching', outpostsId),
  c: land(withOutposts.outposts![0].at, 'Reaching', outpostsId),
})
const read = townsOf(lost)
const seat = read.get('renamed')!
check(markersLost(lost) && seat.home?.x === capital.home[0] && seat.home.z === capital.home[2] && seat.recalled === true, 'a town keeps its home, by Towny’s id, whatever it’s called now')
check(seat.capital === true && warOf(lost).capitals.length === 1 && worldOf(lost).nations.find(({ name }) => name === capital.capitalOf)?.capital?.town === 'Renamed', 'and stays its nation’s capital')
check(read.get('reaching')!.outposts.some((outpost) => String(outpost.at) === String(withOutposts.outposts![0].at)), 'its outposts stay on what land it still has there')
check(read.get('newtown1')!.home === null && read.get('newtown1')!.recalled === true, 'a town founded since has no home to know')
check(townsOf(mapOf({ a: land(at(capital.home), 'Renamed', capitalId, 'Elsewhere') })).get('renamed')!.capital === false, 'one that left its nation is no capital of the next')
check(townsOf(mapOf({ a: land([capital.home[0] + 5000, capital.home[2]], 'Moved', capitalId) })).get('moved')!.home === null, 'a home off its land isn’t its home any more')

const homes = Object.fromEntries(Object.values(others).map(({ label, x, z }) => [`${label}__home`, { label, x: x[0] + 8, y: 64, z: z[0] + 8, icon: 'town' }]))
const sound = mapOf({ a: land(at(capital.home), 'Renamed', capitalId) }, homes)
check(!markersLost(sound) && townsOf(sound).get('renamed')!.home === null && !townsOf(sound).get('renamed')!.recalled, 'a map that has its markers is taken at its word')
check(!markersLost({ sets: { 'towny.markerset': { areas: { a: land([0, 0], 'Alone', uuid(1)) } } } }), 'a handful of areas is no map to judge by')

const post = KNOWN_PLACES.find(({ icon }) => icon === 'trading')!
const posts = worldOf(mapOf({ s: land(post.at, 'RulerSpawn', uuid(99), '', 'Ruler1') })).towns.filter(({ kind }) => kind === 'trading')
check(posts.length === 1 && posts[0].name === post.label, 'a trading post is known by its name')

const interest = { nations: [], towns: ['Renamed'], townyIds: [] }
check(townsMark(townsOf(lost), interest, 'd') !== townsMark(new Map([['renamed', { ...seat, home: null }]]), interest, 'd'), 'the watch sees that a home is back, and writes it')

const path = process.argv[2]
if (path) {
  const file = JSON.parse(readFileSync(path, 'utf8')) as MarkerFile
  const world = worldOf(file)
  const settled = world.towns.filter(({ kind }) => kind === 'town')
  console.log(`\n${path}: ${markersLost(file) ? 'has lost its markers' : 'sound'}; ${settled.filter(({ home }) => home).length} of ${settled.length} towns have a home, ${world.nations.filter((nation) => nation.capital).length} of ${world.nations.length} nations a capital; ${world.towns.reduce((sum, town) => sum + town.outposts.length, 0)} outposts, ${world.towns.filter(({ kind }) => kind === 'trading').length} trading posts`)
  console.log('without a home:', settled.filter(({ home }) => !home).map(({ name }) => name).join(', ') || 'none')
}

if (failed) {
  console.error('\nSome checks failed.')
  process.exit(1)
}
console.log('\nAll good.')
