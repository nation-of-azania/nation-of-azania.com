/**
 * Azeegle Pass: the rules (src/pass/pass.ts), stamping with a made-up live
 * map (src/lib/pass.ts), and who may read a pass. Takes away what it adds.
 * On the seeded development database, or a Postgres of one's own:
 *
 *   pnpm test:pass
 *   DATABASE_ADAPTER=postgres DATABASE_URL=postgres://…@localhost/… pnpm test:pass
 */
import config from '@payload-config'
import { createLocalReq, getPayload } from 'payload'

import { doPass, ownPass, shownPass, stampedAt } from '../src/lib/pass'
import type { LivePlayers } from '../src/maps/players'
import { dayOf, setsOf, showStamps, type PassAct } from '../src/pass/pass'
import type { User } from '../src/payload-types'

if (process.env.VERCEL || (process.env.DATABASE_ADAPTER === 'postgres' && !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ''))) throw new Error('Only on a development database.')

process.exitCode = 1
let failed = false
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

// ── The rules alone ──────────────────────────────────────────────────────────
const late = Date.parse('2026-12-29T23:30:00Z')
check(dayOf('2026-12-30', late) === '2026-12-30' && dayOf('2026-12-29', late) === '2026-12-29', 'the day it is where they are')
check(['2026-12-31', '2026-12-28', '2025-12-29', 'today', 7, undefined].every((day) => dayOf(day, late) === '2026-12-29'), 'no other day, whatever they say')
const places = [
  { id: 1, category: 'stargate' as const, town: 5 },
  { id: 2, category: 'hotel' as const, town: 5 },
  { id: 3, category: 'residence' as const, town: 5 },
  { id: 4, category: 'stargate' as const, town: null },
  { id: 7, category: 'cafe' as const, town: 5, underConstruction: true },
].map((place) => ({ underConstruction: false, ...place }))
const sets = setsOf(places, [{ id: 5, name: 'New_Patown' }, { id: 6, name: 'Empty' }], [{ place: 2 }, { place: 99 }, { place: null }])
check(JSON.stringify(sets.map(({ name, places: of, stamped }) => [name, of, stamped])) === '[["New Patown",[1,2],[2]],["Stargates",[1,4],[]]]', 'the sets: towns with places, homes left out, and the stargates')
check(JSON.stringify(setsOf(places, [{ id: 5, name: 'New_Patown' }], [{ place: 7 }])[0].places) === '[1,2,7]', 'a place under construction is missing from no set, and counts once it’s stamped')

// ── As players ───────────────────────────────────────────────────────────────
const payload = await getPayload({ config })
const mark = Date.now().toString(36)
const tail = mark.slice(-5)
const undo: (() => Promise<unknown>)[] = []
const person = async (name: string, role: User['role'], names: Partial<User> = {}) => {
  const doc = await payload.create({ collection: 'users', data: { username: `${name}-${mark}`, password: `test-${mark}-password`, name, role, ...names } as never, depth: 0 })
  undo.unshift(() => payload.delete({ collection: 'users', id: doc.id }).catch(() => null))
  return { ...doc, collection: 'users' as const }
}
type Asker = Awaited<ReturnType<typeof person>> | null
let map: LivePlayers = { at: 0, online: 0, players: [] }
const stand = (name: string, x: number, z: number) => {
  map = { at: Date.now(), online: 1, players: [{ name, x, y: 64, z, health: 20, armor: 0 }] }
}
const reqOf = (user: Asker) => createLocalReq({ user: (user ?? undefined) as never }, payload)
const act = async (user: Asker, what: PassAct, sent: Record<string, unknown> = {}) => doPass(await reqOf(user), what, sent, async () => map)
const refused = (user: Asker, what: PassAct, sent: Record<string, unknown> = {}): Promise<number> => act(user, what, sent).then(() => 0, (error: { status?: number }) => error.status ?? 500)
const own = async (user: Asker) => (await ownPass(await reqOf(user))).pass!

try {
  const [ann, bea, bob, nameless, admin] = [
    await person('ann', 'player', { minecraftName: `Ann_${tail}` }),
    await person('bea', 'guest', { bedrockName: `.Bea_${tail}` }),
    await person('bob', 'resident', { minecraftName: `Bob_${tail}` }),
    await person('nameless', 'resident'),
    await person('boss', 'admin', { minecraftName: `Bos_${tail}` }),
  ]
  const make = async (data: Record<string, unknown>) => {
    const doc = await payload.create({ collection: 'places', data: { name: `Inn ${mark}`, category: 'hotel', point: { x: 3424, z: 5096 }, ...data } as never, depth: 0 })
    undo.unshift(() => payload.delete({ collection: 'places', id: doc.id }).catch(() => null))
    return doc
  }
  const inn = await make({})
  const home = await make({ category: 'residence' })
  const gone = await make({ name: `Stall ${mark}`, category: 'shop' })

  stand(`Ann_${tail}`, 3424, 5096)
  check((await refused(null, 'stamp', { place: inn.id })) === 401, 'nobody signed out')
  check((await refused(nameless, 'stamp', { place: inn.id })) === 403, 'nor without a player')
  check((await refused(ann, 'stamp', { place: home.id })) === 403, 'nor at a home')
  check((await refused(ann, 'stamp', { place: 0 })) === 404 && (await refused(ann, 'stamp')) === 404, 'nor nowhere')
  check((await refused(bob, 'stamp', { place: inn.id })) === 409, 'nor for one the map can’t see')
  stand(`Ann_${tail}`, 3424, 5140)
  check((await refused(ann, 'stamp', { place: inn.id })) === 409 && (await own(ann)).stamps.length === 0, 'nor from down the road, and nothing is kept of the try')
  map = { at: 0, online: null, players: [], offline: true }
  check((await refused(ann, 'stamp', { place: inn.id })) === 503, 'nor while the map is down')

  stand(`ANN_${tail}`, 3430, 5100)
  const pressed = (await act(ann, 'stamp', { place: inn.id })).stamp!
  check(pressed.name === `Inn ${mark}` && pressed.category === 'hotel' && pressed.first && /^\d{4}-\d{2}-\d{2}$/.test(pressed.on), 'there: the place as it is, the day, and the first ever')
  const again = await act(ann, 'stamp', { place: inn.id })
  check(again.had === true && again.stamp!.id === pressed.id && (await own(ann)).stamps.length === 1, 'pressed again, the same stamp')
  const row = await payload.findByID({ collection: 'stamps', id: pressed.id, depth: 0 })
  check(Object.keys(row).sort().join() === 'category,first,holder,id,name,on,place,town', 'and nothing more is kept: no time, no spot, no player')
  stand(`.Bea_${tail}`, 3424, 5096)
  const both = await Promise.all([act(bea, 'stamp', { place: inn.id }), act(bea, 'stamp', { place: inn.id })])
  check(both[0].stamp!.id === both[1].stamp!.id && !both[0].stamp!.first && (await stampedAt(payload, inn as never)) === 2, 'a Bedrock player from abroad, pressing twice at once: one stamp')
  stand(`Ann_${tail}`, 3424, 5096)
  const inTown = (await act(ann, 'stamp', { place: gone.id })).stamp!
  // The map puts a place in the town it lies in, if there's one there (src/collections/maps/shared.ts).
  const { town } = await payload.findByID({ collection: 'places', id: gone.id, depth: 1 })
  check(inTown.town === (town && typeof town === 'object' ? town.name.replace(/_/g, ' ') : null), `with its town’s name (${inTown.town})`)
  await payload.delete({ collection: 'places', id: gone.id })
  const kept = (await own(ann)).stamps
  check(kept.length === 2 && kept[1].place === null && kept[1].name === `Stall ${mark}`, 'a place taken off the map leaves its stamp')

  const readBy = async (user: Asker) => (await payload.find({ collection: 'stamps', where: { holder: { equals: ann.id } }, overrideAccess: false, user: user as never, depth: 0 }).catch(() => ({ docs: [] }))).docs.length
  check((await readBy(ann)) === 2 && (await readBy(bob)) === 0 && (await readBy(admin)) === 0 && (await readBy(null)) === 0, 'its holder alone reads a pass, admins included')
  const forged = await payload.create({ collection: 'stamps', data: { holder: ann.id, place: inn.id, name: 'x', category: 'hotel', on: '2020-01-01' }, overrideAccess: false, user: ann as never }).then(() => true, () => false)
  await payload.update({ collection: 'users', id: ann.id, data: { passShown: true }, overrideAccess: false, user: ann as never, depth: 0 }).catch(() => null)
  check(!forged && !(await own(ann)).shown, 'nobody prints their own, nor shows a pass but on the pass')

  check((await shownPass(payload, `Ann_${tail}`)) === null, 'a pass is kept to its holder')
  check((await refused(nameless, 'show')) === 403, 'and can’t be shown without a player')
  await act(ann, 'show')
  const seen = await shownPass(payload, `ann_${tail}`)
  check(seen?.player === `Ann_${tail}` && seen.stamps.length === 2 && !JSON.stringify(seen).includes(pressed.on), 'until they show it, by the month and no closer')
  check(!JSON.stringify(showStamps(kept)).includes('"on"') && showStamps(kept).every(({ id }, index) => id === index + 1), 'the day is left out whole, and the stamps’ running numbers with it')
  await act(ann, 'hide')
  check((await shownPass(payload, `Ann_${tail}`)) === null, 'and hidden again')
  check((await refused(bob, 'remove', { stamp: pressed.id })) === 404 && (await act(ann, 'remove', { stamp: pressed.id })).pass!.stamps.length === 1, 'a stamp is taken out by its holder only')
  await payload.delete({ collection: 'users', id: ann.id })
  check((await payload.count({ collection: 'stamps', where: { name: { equals: `Stall ${mark}` } } })).totalDocs === 0, 'an account’s stamps go with it')
} finally {
  for (const step of undo) await step()
}
if (!failed) process.exitCode = 0
console.log(failed ? 'Failed.' : 'All good.')
process.exit(process.exitCode)
