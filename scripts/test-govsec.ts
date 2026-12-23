/**
 * Azeegle GovSec's record, report and clearances (src/govsec, src/access/govsec.ts):
 * that a day packs and merges without losing a sighting, that each finding is
 * made when it should be and not otherwise, and that nobody is shown a nation
 * they aren't cleared for.
 *
 *   pnpm test:govsec
 */
import { clearanceOf } from '../src/access/govsec'
import { chunkOf, countsOf, EMPTY_DAY, mergeRecords, slotsRead, unpackSightings, withReading, type DayRecord } from '../src/govsec/record'
import { fightOf, legOf, unpackTrail, type Fight } from '../src/govsec/company'
import type { Fighter } from '../src/maps/fights'
import { packBits } from '../src/maps/slots'
import { chart, dayTownsOf, reportFor, reportOf, sureOf, TOP_SHARE, unchart, type Finding, type RecordedDay, type Report } from '../src/govsec/report'
import { withSlot } from '../src/lib/presence'
import type { World, WorldTown } from '../src/maps/world'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

// The record.
const at = (name: string, x: number, z: number) => ({ name, x, z })
let day: DayRecord = withReading(EMPTY_DAY, [at('Ann', -1, 100_000), at('.Bo', 40, -40)], 0)
day = withReading(day, [at('Ann', 17, 17)], 287)
check(JSON.stringify(unpackSightings(day.sightings.Ann)) === JSON.stringify([{ slot: 0, cx: -1, cz: 6250 }, { slot: 287, cx: 1, cz: 1 }]), 'sightings pack and unpack, to the edges of the world and the day')
check(slotsRead(day.read).join() === '0,287', 'the slots read are known')
check(slotsRead(withReading(EMPTY_DAY, [], 5).read).join() === '5', 'a reading with nobody on still counts as read')
const merged = mergeRecords(withReading(EMPTY_DAY, [at('Ann', 0, 0)], 3), day)
check(unpackSightings(merged.sightings.Ann).length === 3 && slotsRead(merged.read).length === 3, 'two halves of a day join')
check(unpackSightings(mergeRecords(day, day).sightings.Ann).length === 2, 'the same half twice counts once')
check(countsOf(day.sightings).Ann === 2, 'a day let go keeps how often each was seen')
check(unpackSightings('%%%').length === 0, 'an unreadable entry is empty')
check(chunkOf(-1) === -1 && chunkOf(15) === 0, 'chunks round down')

// A small world.
const square = (x: number, z: number, size = 64) => ({ x: [x, x + size, x + size, x], z: [z, z, z + size, z + size] })
const town = (name: string, nation: string | null, x: number, people: string[], extra: Partial<WorldTown> = {}): WorldTown => ({
  id: `id-${name}`, name, nation, kind: 'town', capital: false, ruler: people[0] ?? null, residents: people.length, people, chunks: 16, founded: null,
  publicSpawn: null, bank: 20_000, rulerBalance: null, culture: null, religion: null, income: null, resource: null, home: [x + 32, 32], claims: [square(x, 0)], outposts: [], colour: null, ...extra,
})
const towns = [
  town('Cape', 'Azania', 0, ['Citizen']),
  town('Red', 'Redland', 10_000, ['RedKing', 'Red2', 'Red3', 'Red4']),
  town('Blue', 'Blueland', 20_000, ['BlueKing', 'Blue2', 'Blue3']),
  town('Spawn', null, 30_000, [], { kind: 'trading' }),
]
const nation = (name: string, residents: number) => ({ name, colour: null, capital: null, towns: 1, residents, chunks: 16 })
const world: World = { at: 0, nations: [nation('Azania', 1), nation('Redland', 4), nation('Blueland', 3)], towns }
const now = Date.parse('2026-12-21T20:00:00Z')
const dayAt = (ago: number) => new Date(now - ago * 86_400_000).toISOString().slice(0, 10)
/** A day read every hour, `who` saying where each is at an hour. */
const dayOf = (ago: number, who: (hour: number) => ReturnType<typeof at>[]): RecordedDay => {
  let record = EMPTY_DAY
  for (let hour = 0; hour < 24; hour++) if (ago > 0 || hour < 20) record = withReading(record, who(hour), hour * 12)
  return { day: dayAt(ago), read: record.read, sightings: record.sightings, counts: null }
}
const days = Array.from({ length: 20 }, (_, i) =>
  dayOf(19 - i, (hour) => [
    at('Citizen', 32, 32),
    // Home in the evening, and abroad with Red3 at noon.
    ...(hour >= 18 ? [at('RedKing', 10_032, 32)] : hour === 12 ? [at('RedKing', 20_032, 32), at('Red3', 20_040, 32)] : []),
    // Gone these ten days.
    ...(19 - i >= 10 && hour === 5 ? [at('Blue2', 20_032, 32)] : []),
    // Three by Cape today.
    ...(i === 19 && hour === 19 ? [at('Red2', 200, 32), at('Red3', 210, 32), at('Red4', 220, 32)] : []),
    // Everyone passes through spawn.
    ...(hour === 3 ? [at('Red4', 30_032, 32), at('Blue3', 30_032, 32)] : []),
  ]),
)
const old = dayTownsOf(world)
const week = { ...old, 'id-Red': ['Red', 'Redland', 'RedKing', 9, 16, 90_000] as (typeof old)[string] }
const yesterday = { ...old, 'id-Gone': ['Gone', 'Redland', null, 1, 1, null] as (typeof old)[string], 'id-Blue': ['Blue', 'Redland', 'BlueKing', 3, 16, 20_000] as (typeof old)[string] }
const report = reportOf({
  now, days, towns: [{ day: dayAt(7), towns: week }, { day: dayAt(1), towns: yesterday }], world,
  ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [{ nation: 'redland', stance: 'war', note: null, statement: null }],
})
const player = (name: string) => report.players.find((one) => one.name === name)
const king = player('RedKing')!
check(report.players.filter((one) => one.ours).map((one) => one.name).join() === 'Citizen' && report.towns.filter((one) => one.ours).map((one) => one.name).join() === 'Cape' && report.nations.filter((one) => one.ours).map((one) => one.name).join() === 'Azania', 'Azania’s own are marked as such, and nobody else')
check(king.nation === 'Redland' && king.mayor && king.places[0].town === 'Red' && king.places[1].town === 'Blue', 'a player’s town, office and usual places')
check(king.hours[18] === 1 && king.hours[4] === 0 && king.hours[12] === 1, 'their hours, of the readings made')
check(king.places[0].hours[18] === 20 && king.places[0].hours[12] === 0 && king.places[1].hours[12] === 20, 'and at which hours they’re at each')
check(king.with[0]?.name === 'Red3' && king.with[0].readings === 20 && king.with.length === 1, 'whom they go about with')
check(player('Red4')!.with.every((other) => other.name !== 'Blue3'), 'passing through spawn together is no company')
const red = report.nations.find((one) => one.name === 'Redland')!
check(red.stance === 'war' && red.sessions.length === 3 && red.sessions.find((one) => one.hour === 19)!.average === 1, 'how many of a nation are on in each session, by the server’s clock')
const blue = report.towns.find((one) => one.name === 'Blue')!
check(blue.visitors.map((one) => one.name).join() === 'RedKing,Red3' && blue.rulerSeen === null, 'a town’s visitors, and a mayor never seen')
const of = (kind: Finding['kind']) => report.findings.filter((one) => one.kind === kind)
const gathering = of('gathering')[0]
check(of('gathering').length === 1 && gathering.kind === 'gathering' && gathering.players.length === 3 && gathering.near === 'Cape' && report.findings[0] === gathering, 'a gathering by an Azanian town comes first')
check(of('fallen').length === 1 && of('moved').length === 1 && of('founded').length === 0, 'a town fallen, and one gone over')
check(of('residents').length === 1 && of('bank').length === 1 && of('chunks').length === 0, 'a town losing residents and money')
check(of('mayor').map((one) => one.kind === 'mayor' && one.player).join() === 'BlueKing', 'a mayor not seen')
check(of('quiet').map((one) => one.kind === 'quiet' && one.player).join() === 'Blue2', 'a player gone quiet')
const short = reportOf({ now, days: days.slice(-3), towns: [], world, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [] })
check(!short.findings.some((one) => one.kind === 'mayor' || one.kind === 'quiet'), 'a short record says nobody is missing')
const let_go = reportOf({ now, days: [{ day: dayAt(19), read: '', sightings: null, counts: { BlueKing: 4 } }, ...days.slice(1)], towns: [], world, ours: [], relations: [] })
check(let_go.towns.find((one) => one.name === 'Blue')!.rulerSeen === Date.parse(`${dayAt(19)}T00:00:00Z`), 'a day whose positions are gone still says who was seen')
check(sureOf(5, 1) === 'low' && sureOf(500, 2) === 'low' && sureOf(20, 5) === 'fair' && sureOf(60, 10) === 'good', 'many readings on few days are still little to go on')

// With Azeegle Maps' record of who was online: longer, and with those the map hides.
const slotsOf = (names: string[], hours: number[]) => hours.reduce((slots, hour) => withSlot(slots, names, hour * 12), {} as Record<string, string>)
const online = Array.from({ length: 40 }, (_, i) => ({ day: dayAt(40 - i), slots: { ...slotsOf(['Red2', 'BlueKing'], [18]), ...slotsOf(['Hidden'], [6]) } }))
const both = reportOf({ now, days: days.slice(-3), online, towns: [], world, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [] })
const hidden = both.players.find((one) => one.name === 'Hidden')!
check(hidden.last === null && hidden.places.length === 0 && hidden.readings === 0 && hidden.sure === 'low' && hidden.online.days === 40 && hidden.online.sure === 'fair' && hidden.hours[6]! > 0.9, 'someone the map hides has their hours, and no place')
check(both.online.days === 41 && both.days === 3 && both.towns.find((one) => one.name === 'Blue')!.rulerSeen === Date.parse(`${dayAt(1)}T18:00:00Z`), 'the longer record says when a mayor was last on')
const gone = reportOf({ now, days: days.slice(-1), online: online.slice(0, 20), towns: [], world, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [] })
check(!both.findings.some((one) => one.kind === 'mayor') && gone.findings.some((one) => one.kind === 'mayor' && one.player === 'BlueKing' && one.days === 21), 'and who has been gone, from the first report')
const joined = reportOf({ now, days: days.slice(-1), towns: [], world: { ...world, towns: [...towns, town('New', 'Azania', 40_000, ['Newcomer', 'Red2'])] }, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [] })
check(joined.towns.find((one) => one.name === 'New')?.ours === true && joined.players.find((one) => one.name === 'Red2')?.ours === true, 'a town just come to Azania is its own before the site has heard of it')
const left = reportOf({ now, days: days.slice(-1), towns: [], world: { ...world, towns: [...towns, town('Old', 'Azania', 40_000, ['Loyal']), town('Lost', 'Redland', 50_000, ['Turncoat'])] }, ours: ['Cape', 'Old', 'Lost'].map((name) => ({ townyId: `id-${name}`, name })), relations: [] })
check(!left.nations.find((one) => one.name === 'Redland')!.ours && !left.players.some((one) => one.nation === 'Redland' && one.ours), 'and one gone over doesn’t make its new nation Azania’s')
check(reportOf({ now, days: [], online: [{ day: 'nonsense', slots: { X: packBits(new Uint8Array(36).fill(255)) } }, { day: dayAt(1), slots: null }], towns: [], world, ours: [], relations: [] }).players.length === 0, 'an unreadable day counts for nothing')

// The charts' figures: twenty days on which Pal1 and Pal2 are on in the same two hours, a different two each day, while Steady always is.
check(chart([null, 0, 0.2, 7, 99]) === '-017z' && unchart('-017z', TOP_SHARE).join() === `,0,${1 / 35},0.2,1`, 'a chart keeps nothing read, none and hardly any apart')
const pals = Array.from({ length: 20 }, (_, i) => ({
  day: dayAt(20 - i),
  slots: Array.from({ length: 24 }, (_, hour) => hour).reduce(
    (slots, hour) => withSlot(slots, ['Steady', ...(hour === i || hour === (i + 7) % 24 ? ['RedKing', 'Red2'] : []), ...(hour === (i + 3) % 24 ? ['Citizen'] : [])], hour * 12),
    {} as Record<string, string>,
  ),
}))
const drawn = reportOf({ now, days: [], online: pals, towns: [], world, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [] })
const pal = drawn.players.find((one) => one.name === 'RedKing')!
const steady = drawn.players.find((one) => one.name === 'Steady')!
check(drawn.charts?.days.length === 20 && steady.daily === 'z'.repeat(20) && steady.week?.length === 168 && !/[^z-]/.test(steady.week), 'someone always on is on in every hour of the week, every day')
check(steady.attended?.length === 3 && steady.attended.every((one) => one.came === one.of && one.of >= 19), 'and came to every battle session')
check(pal.peers?.map((one) => one.name).join() === 'Red2' && pal.peers[0].days === 20 && pal.peers[0].lift > 5 && !steady.peers, 'who’s on when another is, but not with someone who always is')
const pair = drawn.nations.find((one) => one.name === 'Redland')!
check(pair.daily === '2'.repeat(20) && pair.week?.length === 168 && pair.history?.length === 3 && pair.history.every((one) => one.most.length === 20 && /^[02-]+$/.test(one.most)), 'a nation day by day, and at each session')
check(drawn.towns.find((one) => one.name === 'Red')?.daily === '2'.repeat(20), 'and a town')
const mates = { ...drawn, players: drawn.players.map((one) => (one === pal ? { ...one, peers: [...one.peers!, { name: 'Citizen', nation: 'Azania', ours: true as const, readings: 40, days: 9, lift: 3 }] } : one)) }
check(!/Citizen/.test(JSON.stringify(reportFor(mates, clearanceOf({ role: 'resident', clearance: 'analyst' })!))), 'an analyst isn’t told that one of Azania’s own is on with them')


// Who may read it.
const analyst = { role: 'resident', clearance: 'analyst' } as const
check(clearanceOf(null) === null && clearanceOf({ role: 'resident' }) === null && clearanceOf({ role: 'editor', clearance: 'none' }) === null && clearanceOf({ role: 'resident', clearance: 'owner' }) === null, 'nobody is cleared by default, editors included')
check(clearanceOf({ role: 'guest', clearance: 'analyst' }) === null && clearanceOf({ role: 'guest', clearance: 'director' }) === null, 'a guest never is')
check(clearanceOf({ role: 'admin' })?.home === true && clearanceOf({ role: 'editor', clearance: 'director' })?.home === true && clearanceOf({ role: 'editor', clearance: 'analyst' })?.home === false, 'Azania’s own are for admins and directors')
check(clearanceOf({ role: 'admin' })?.nations === null && clearanceOf({ ...analyst, clearedNations: [' '] })?.nations === null, 'admins and analysts read of every nation abroad')
// Red3 kept company with the citizen for a while, and the citizen visited Red, so that there's more to leave out.
const mixed = reportOf({
  now,
  days: days.map((one, i) => ({ ...one, ...(({ read, sightings }) => ({ read, sightings }))(withReading({ read: one.read, sightings: one.sightings! }, [at('Citizen', 10_032, 32), at('Blue2', 10_040, 32)], 8 * 12 + 1 + (i % 3))) })),
  towns: [{ day: dayAt(7), towns: { ...week, 'id-Cape': ['Cape', 'Azania', 'Citizen', 9, 60, 90_000] } }],
  world, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [],
})
const named = (of: unknown) => /Citizen/.test(JSON.stringify(of))
const asDirector = reportFor(mixed, clearanceOf({ role: 'resident', clearance: 'director' })!)
check(asDirector.players.some((one) => one.name === 'Citizen') && asDirector.players.find((one) => one.name === 'Blue2')!.with[0].name === 'Citizen' && asDirector.towns.find((one) => one.name === 'Red')!.visitors.some((one) => one.name === 'Citizen') && asDirector.findings.some((one) => one.ours), 'a director reads of Azania’s own, wherever they come up')
const asAnalyst = reportFor(mixed, clearanceOf(analyst)!)
check(!named(asAnalyst) && !asAnalyst.findings.some((one) => 'town' in one && one.town === 'Cape') && !asAnalyst.towns.some((one) => one.name === 'Cape') && !asAnalyst.nations.some((one) => one.name === 'Azania') && asAnalyst.players.length > 0, 'an analyst reads nothing of them, nowhere in the report')
check(!named(reportFor(mixed, clearanceOf({ ...analyst, clearedNations: ['Azania'] })!)), 'and naming Azania among an analyst’s nations doesn’t give it')
const scopedDirector = reportFor(mixed, clearanceOf({ role: 'resident', clearance: 'director', clearedNations: ['Blueland'] })!)
check(named(scopedDirector) && !/Red[2-4K]/.test(JSON.stringify(scopedDirector.players)), 'a director for one nation abroad reads of it and of Azania')
const scoped = reportFor(report, clearanceOf({ ...analyst, clearedNations: ['blueland'] })!)
check(scoped.players.length > 0 && !/Red/.test(JSON.stringify(scoped)), 'cleared for one nation, nothing of another’s is in the report')
check(reportFor(report, { nations: ['Nowhere'], home: false }).players.length === 0, 'cleared for a nation that isn’t there, nothing is')

// Company, fights and ways (src/govsec/company.ts).
const vital = withReading(EMPTY_DAY, [{ name: 'Ann', x: 40, z: -40, health: 20, armor: 0 }, { name: 'Bo', x: 0, z: 0, health: 0, armor: 20 }, { name: 'Cy', x: 0, z: 0, health: null, armor: null }], 287)
const [ann, bo, cy] = ['Ann', 'Bo', 'Cy'].map((name) => unpackSightings(vital.sightings[name])[0])
check(ann.slot === 287 && ann.cx === 2 && ann.cz === -3 && ann.health === 1 && ann.armour === 0 && bo.health === 0 && bo.armour === 1, 'health and armour are kept beside the chunk')
check(cy.health === undefined && cy.armour === undefined, 'and unknown stays unknown')

type Someone = { name: string; x: number; z: number; health?: number }
/** Five days read every quarter of an hour from noon, `who` saying where each is at each reading. */
const quarters = (who: (day: number, i: number) => Someone[]): RecordedDay[] =>
  Array.from({ length: 5 }, (_, d) => {
    let record = EMPTY_DAY
    for (let i = 0; i < 16; i++) record = withReading(record, who(d, i).map((one) => ({ armor: 20, health: 20, ...one })), 144 + i * 3)
    return { day: dayAt(5 - d), read: record.read, sightings: record.sightings, counts: null }
  })
const made = (who: Parameters<typeof quarters>[0], fights: Fight[] = []) =>
  reportOf({ now, days: quarters(who), fights, towns: [], world, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [] })
const tie = (from: Report, a: string, b: string) => from.players.find((one) => one.name === a)?.with.find((one) => one.name === b)
const siege = (d: number, hour = 18): Fight => {
  const start = Date.parse(`${dayAt(d)}T${hour}:00:00Z`)
  const side = (names: string[], side: 'attackers' | 'defenders') => names.map((name) => ({ name, side, from: start, to: start + 1_800_000 }))
  return { start, town: 'Blue', at: [20_032, 32], attacker: 'Redland', defender: 'Blueland', fighters: [...side(['RedKing', 'Red2'], 'attackers'), ...side(['BlueKing'], 'defenders')] }
}

const travellers = made((_, i) => [{ name: 'RedKing', x: 40_000 + 400 * (i % 8), z: 0 }, { name: 'BlueKing', x: 40_010 + 400 * (i % 8), z: 0 }])
const friends = tie(travellers, 'RedKing', 'BlueKing')
check(friends?.as === 'company' && friends.moved === 75 && friends.places! > 5 && friends.sure === 'fair', 'two who move on together keep company')
const idle = tie(made(() => [{ name: 'RedKing', x: 40_000, z: 0 }, { name: 'BlueKing', x: 40_010, z: 0 }]), 'RedKing', 'BlueKing')
check(idle?.meetings === 5 && idle.moved === 0 && idle.sure === 'low', 'left standing side by side for hours is one meeting a day, and little to go by')
check(!tie(made(() => [{ name: 'Red2', x: 10_020, z: 20 }, { name: 'Red3', x: 10_030, z: 20 }]), 'Red2', 'Red3'), 'neighbours at home aren’t company')
check(!tie(made(() => Array.from({ length: 12 }, (_, i) => ({ name: i ? `Guest${i}` : 'RedKing', x: 40_000 + i, z: 0 }))), 'RedKing', 'Guest1'), 'nor is a crowd')
check(!tie(made(() => [{ name: 'RedKing', x: 40_000, z: 0 }, { name: 'BlueKing', x: 40_100, z: 0 }]), 'RedKing', 'BlueKing'), 'nor are people a hundred blocks apart')

const war = [siege(1), siege(2), siege(3), siege(4)]
const none = made(() => [], war)
const passing = (health: number) => made((_, i) => (i % 8 === 0 ? [{ name: 'RedKing', x: 40_000, z: 0, health }, { name: 'BlueKing', x: 40_010, z: 0 }] : []), war.slice(0, 1))
check(none.players.length === 0 && tie(passing(8), 'RedKing', 'BlueKing')?.clashes === 10 && tie(passing(8), 'RedKing', 'BlueKing')?.as === 'unclear', 'enemies near each other, one of them hurt: likely a fight, and no company')
check(tie(passing(20), 'RedKing', 'BlueKing')?.unclear === 10, 'enemies near each other for a moment, unhurt: nobody knows')
const peace = made((_, i) => (i < 6 ? [{ name: 'RedKing', x: 40_000, z: 0 }, { name: 'BlueKing', x: 40_010, z: 0 }] : []), war.slice(0, 1))
check(tie(peace, 'RedKing', 'BlueKing')?.as === 'company', 'enemies who stay an hour, unhurt, are at peace')
// By the banner, while the battle is on.
const noon = [1, 2, 3, 4].map((d) => siege(d, 12))
const battle = made((_, i) => (i < 4 ? [{ name: 'RedKing', x: 20_100, z: 100 }, { name: 'Red2', x: 20_100, z: 100 }, { name: 'BlueKing', x: 20_110, z: 100 }] : []), noon)
const spread = made((_, i) => (i < 4 ? [0, 10, 20].map((dx, n) => ({ name: ['RedKing', 'Red2', 'BlueKing'][n], x: (i % 2 ? 19_920 : 20_150) + dx, z: 150 })) : []), noon)
check(spread.gatherings!.filter((one) => one.of === null && one.mood === 'battle').map((one) => `${one.at} ${one.readings}`).join() === '20032,32 16', 'a siege’s battle is one place, wherever about the banner they are')
check(tie(battle, 'RedKing', 'Red2')?.as === 'beside' && tie(battle, 'RedKing', 'BlueKing')?.as === 'against' && tie(battle, 'BlueKing', 'RedKing')?.against === 4, 'who fights beside whom, and against whom')
// The fifth day's reading had no battle on.
check(tie(battle, 'RedKing', 'BlueKing')!.readings === 4, 'being near each other in a battle is no meeting')
check(battle.players.find((one) => one.name === 'RedKing')!.fought === 4, 'and how many battles they fought in')
const nationsAt = (fight: Fight, then: Record<string, string | null>): Fight => ({ ...fight, fighters: fight.fighters.map((one) => ({ ...one, nation: then[one.name] ?? null })) })
const asThen = { RedKing: 'Redland', Red2: 'Redland', BlueKing: 'Blueland' }
const fightsNow = noon.map((fight) => nationsAt(fight, asThen))
const by = (from: Report, name: string) => from.players.find((one) => one.name === name)!
const crowd = (d: number, i: number) => (d < 4 && i < 4 ? ['RedKing', 'Red2', 'Red3', 'BlueKing'].map((name) => ({ name, x: 20_100, z: 100 })) : [])
const wars = made(crowd, fightsNow)
check(JSON.stringify(by(wars, 'RedKing').wars) === JSON.stringify([{ nation: 'Redland', for: 4, against: 0 }, { nation: 'Blueland', for: 0, against: 4 }]), 'for whom they fought, and against whom')
check(wars.between!.map((one) => `${one.a} ${one.b} ${one.against} ${one.beside}`).join() === 'Blueland Redland 4 0' || wars.between!.map((one) => `${one.b} ${one.a} ${one.against} ${one.beside}`).join() === 'Blueland Redland 4 0', 'which nations fight each other')
// Red2 was a Bluelander then, and fought for it.
const turned = noon.map((fight) => nationsAt({ ...fight, fighters: fight.fighters.map((one) => (one.name === 'Red2' ? { ...one, side: 'defenders' as const } : one)) }, { ...asThen, Red2: 'Blueland' }))
const since = made(crowd, turned)
check(tie(since, 'RedKing', 'Red2')?.formerly === true && tie(since, 'RedKing', 'Red2')?.against === 4 && !tie(since, 'RedKing', 'BlueKing')?.formerly, 'two of one nation who fought each other did before they were')
const mistold = made(crowd, turned.map((fight) => nationsAt(fight, asThen)))
check(!tie(mistold, 'RedKing', 'Red2')?.against && mistold.between!.every((one) => one.a !== one.b), 'and two of one nation at the time never fought each other')
check(reportFor(wars, { nations: ['Redland'], home: false }).between!.length === 0 && reportFor(wars, { nations: null, home: false }).between!.length === 1, 'what’s between two nations takes clearance for both')

// Whose side a nation is on: battles' rows as the tracker saves them, among four invented nations.
const four: World = { ...world, nations: [...world.nations, nation('Goldland', 2), nation('Greyland', 2)] }
type Someone2 = Pick<Fighter, 'name' | 'side' | 'by'> & { nation: string | null; deaths?: number[] }
const row = (n: number, attacker: string, defender: string, who: Someone2[]) =>
  fightOf({
    startedAt: new Date(now - (30 - n) * 86_400_000).toISOString(), town: 'Keep', attacker, defender, banner: [60_000, 0],
    fighters: who.map(({ deaths = [], by, ...one }): Fighter => ({ ...one, ...(by && { ally: true, by }), zone: 1800, banner: 0, first: 0, last: 3000, stays: [], deaths: deaths.map((at) => ({ at, confirmed: true })) })),
  })!
const told = (rows: Fight[], a: string, b: string) => {
  const one = reportOf({ now, days: [], fights: rows, towns: [], world: four, ours: [{ townyId: 'id-Cape', name: 'Cape' }], relations: [] }).between!.find((tie) => [tie.a, tie.b].includes(a) && [tie.a, tie.b].includes(b))
  return one ? `${one.beside} beside, ${one.against} against` : 'nothing'
}
const times = (many: number, one: (n: number) => Fight, from = 0) => Array.from({ length: many }, (_, n) => one(from + n))
const soldiers = (deaths: number[]): Someone2[] => [{ name: 'RedKing', side: 'attackers', nation: 'Redland', deaths }, { name: 'BlueKing', side: 'defenders', nation: 'Blueland' }]
const came = (side: 'attackers' | 'defenders', by: Fighter['by'], deaths: number[] = [], names = ['Gold1', 'Gold2'], of = 'Goldland'): Someone2[] => names.map((name) => ({ name, side, by, nation: of, deaths }))
const goldAtRed = (many: number, who: (n: number) => Someone2[], from = 0) => times(many, (n) => row(n, 'Redland', 'Blueland', who(n)), from)

// Goldland fights Redland for nobody's side: its players die where Redland's soldiers die, and what Blueland scores then is for those.
const rivals = goldAtRed(12, () => [...soldiers([600, 1500]), ...came('attackers', 'kill', [620, 1480])])
check(told(rivals, 'Goldland', 'Redland') === 'nothing' && told(rivals, 'Goldland', 'Blueland') === 'nothing', 'who dies among a side’s soldiers isn’t taken for one of them')
check(told(goldAtRed(12, () => [...soldiers([600]), ...came('attackers', 'alliance', [2000])]), 'Goldland', 'Redland') === 'nothing', 'nor does an alliance taken for granted prove itself')
const fell = goldAtRed(4, () => [...soldiers([600]), ...came('attackers', 'kill', [2000])])
check(told(fell, 'Goldland', 'Redland') === 'nothing' && told(goldAtRed(20, () => [...soldiers([600]), ...came('attackers', 'kill', [2000])]), 'Goldland', 'Redland') === 'nothing', 'nor deaths of theirs alone, however many, that the enemy seemed to score')
check(told([...fell, row(4, 'Redland', 'Blueland', [...soldiers([600]), ...came('attackers', 'banner', [], ['Gold1'])])], 'Goldland', 'Redland') === '5 beside, 0 against', 'until one of them has taken the banner for it: then those count too')
const allies = goldAtRed(4, () => [...soldiers([600]), ...came('attackers', 'banner')])
check(told(allies, 'Goldland', 'Redland') === '4 beside, 0 against' && told(allies, 'Goldland', 'Blueland') === '0 beside, 4 against', 'and so does the banner: beside the one, against the other')
check(told(allies.slice(0, 2), 'Goldland', 'Redland') === 'nothing', 'twice is chance')
check(told(goldAtRed(8, () => [...soldiers([]), ...came('attackers', 'banner', [], ['Gold1'])]), 'Goldland', 'Redland') === 'nothing', 'and one hireling isn’t a nation, however often they come')
check(told(goldAtRed(4, () => [...soldiers([]), ...came('attackers', 'banner', [], ['Gold1']), ...came('defenders', 'banner', [], ['Gold2'])]), 'Goldland', 'Redland') === 'nothing', 'nor has a nation split between the sides one')
const guests = goldAtRed(6, () => [...soldiers([]), ...came('attackers', 'banner'), ...came('attackers', 'banner', [], ['Grey1', 'Grey2'], 'Greyland')])
check(told(guests, 'Goldland', 'Greyland') === 'nothing' && told(guests, 'Greyland', 'Redland') === '6 beside, 0 against', 'two who both help a third are no friends for that')
const opposed = goldAtRed(5, () => [...soldiers([]), ...came('attackers', 'banner'), ...came('defenders', 'banner', [], ['Grey1', 'Grey2'], 'Greyland')])
check(told(opposed, 'Goldland', 'Greyland') === '0 beside, 5 against', 'but who help two that fight each other fight each other')
const siegeOfGold = (n: number) => row(n, 'Redland', 'Goldland', [{ name: 'RedKing', side: 'attackers', nation: 'Redland' }])
check(told([...allies, siegeOfGold(10)], 'Goldland', 'Redland') === '0 beside, 1 against' && told([siegeOfGold(10), ...allies], 'Goldland', 'Redland') === '0 beside, 1 against', 'a siege of one by the other ends what was between them, whoever came and in whatever order it’s read')
check(told([siegeOfGold(0), ...goldAtRed(4, () => [...soldiers([]), ...came('attackers', 'banner')], 5)], 'Goldland', 'Redland') === '4 beside, 1 against', 'and they may make it up again')
check(told([...allies.slice(0, 2), siegeOfGold(3), ...goldAtRed(2, () => [...soldiers([]), ...came('attackers', 'banner')], 5)], 'Goldland', 'Redland') === '0 beside, 1 against', 'which takes as much to show as before')
const [guess] = rivals
check(guess.fighters.length === 4 && guess.fighters.filter((one) => one.guessed).map((one) => one.name).join() === 'Gold1,Gold2', 'those whose side is a guess were in the battle all the same')
// The same for players: a guess says neither whom they fought for nor beside whom.
const met = made((d, i) => (d < 4 && i < 4 ? ['RedKing', 'Red2', 'BlueKing'].map((name) => ({ name, x: 20_100, z: 100 })) : []), noon.map((fight) => ({ ...fight, fighters: fight.fighters.map((one) => (one.name === 'Red2' ? { ...one, guessed: true as const } : one)) })))
check(by(met, 'Red2').fought === 4 && by(met, 'Red2').wars?.length === 0 && !tie(met, 'RedKing', 'Red2')?.beside && !tie(met, 'Red2', 'BlueKing')?.against && tie(met, 'RedKing', 'BlueKing')?.against === 4, 'and so it is for players')

const field = battle.gatherings!.filter((one) => one.of === null)
check(field.length === 2 && field.find((one) => one.mood === 'battle')?.readings === 16 && field.find((one) => one.mood === 'battle')?.people === 3, 'a battle is told apart from the same place at peace')

const party = made((_, i) => (i < 4 ? ['Citizen', 'Red2', 'Red3', 'Red4'].map((name, n) => ({ name, x: 50_000 + n * 10, z: 0 })) : []))
const seenBy = (level: Parameters<typeof reportFor>[1]) => reportFor(party, level).gatherings!
const [abroadOnly, withOurs, brief] = [seenBy({ nations: null, home: false }), seenBy({ nations: null, home: true }), seenBy({ nations: ['Blueland'], home: false })]
check(abroadOnly.filter((one) => one.of === null).map((one) => `${one.people} ${one.most} ${one.who.length}`).join() === '3 3 3' && !JSON.stringify(abroadOnly).includes('Citizen'), 'an analyst’s gatherings neither name nor count Azania’s own')
check(withOurs.filter((one) => one.of === null).map((one) => one.people).join() === '4', 'a director’s have them, once')
check(brief.length === 0 && seenBy({ nations: ['Redland'], home: false }).map((one) => one.of).join() === 'Redland', 'and someone cleared for one nation sees only its own')

const commute = made((d, i) => [{ name: 'RedKing', x: i < 5 ? 10_032 : i < 8 ? 15_000 : 20_032, z: 32 }, { name: 'Red2', x: i < 8 ? 10_032 : 20_032, z: 32 }].filter(() => d < 4))
const way = commute.players.find((one) => one.name === 'RedKing')!
check(way.routes?.length === 2 && way.routes.every((one) => one.trips === 4 && one.days === 4), 'usual trips are known')
check(commute.nations.find((one) => one.name === 'Redland')!.routes!.every((one) => one.players >= 2) === true, 'a nation’s by two of its players at least')
const trail = unpackTrail(way.trail!)
check(trail.length >= 3 && trail.every((stop, i) => !i || stop.from > trail[i - 1].to) && now - trail[0].to <= 3 * 86_400_000, 'three days’ trail packs and unpacks, in order')
check(legOf(trail[0], trail[1]) === 'way' && legOf({ at: [0, 0], from: 0, to: 0 }, { at: [20_000, 0], from: 300_000, to: 300_000 }) === 'jump' && legOf({ at: [0, 0], from: 0, to: 0 }, { at: [50, 0], from: 7_200_000, to: 7_200_000 }) === 'gap', 'a way, a jump and a gap are told apart')

process.exit(failed ? 1 : 0)
