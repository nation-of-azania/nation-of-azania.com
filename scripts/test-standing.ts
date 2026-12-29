/**
 * Who may add, change, take away and own what on Azeegle Maps, in any
 * nation; an account by invitation; and a walk in the game that proves a player. Asked
 * of Payload as each account, on the seeded development database (`pnpm
 * seed` first), in SQLite only, against the world as it's last saved or
 * read; takes away what it adds.
 *
 *   pnpm test:standing
 */
import config from '@payload-config'
import { createLocalReq, getPayload } from 'payload'

import { isMemberFor } from '../src/access'
import { describe } from '../src/lib/describe'
import { changeOwnership } from '../src/lib/ownership'
import { worldReading } from '../src/lib/snapshot'
import { undoWork } from '../src/lib/undoWork'
import { claimants, confirmClaim, findClaimant, refuseClaim, sayWho } from '../src/lib/claims'
import { acceptInvite } from '../src/lib/invites'
import { arrive, beginWalk, finishJoin, finishLink, finishReset, type Tools } from '../src/lib/walk'
import type { Point } from '../src/maps/geo'
import { changeLevel, livesIn, mayAddPhotos, mayTakeAway, ownerStanding } from '../src/maps/standing'
import { WALKS_ON } from '../src/maps/walk'
import type { WorldTown } from '../src/maps/world'
import type { User } from '../src/payload-types'

if (process.env.DATABASE_ADAPTER === 'postgres' || process.env.VERCEL) throw new Error('Only on the development database.')
process.exitCode = 1
let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}
const refused = async (work: Promise<unknown>, status?: number) =>
  work.then(() => false, (error: { status?: number }) => status === undefined || error.status === status || (console.log('     got', error.status, (error as Error).message), false))

// ── The rules themselves ─────────────────────────────────────────────────────
const town = { ruler: 'Mayor', people: ['Baker', '.Pocket'] }
const entry = (more: object = {}) => ({ mine: false, madeUnder: 'Mayor', owner: null, ownerOutside: false, keepsOwner: false, ...more })
check(livesIn(['baker'], town) && livesIn(['Mayor'], town) && livesIn(['.pocket'], town) && !livesIn(['Pocket'], town), 'residents and the mayor live in a town, in any case; a dot matters')
check(changeLevel(['Mayor'], town, entry()) === 'all' && changeLevel(['Mayor'], town, entry({ madeUnder: 'Before' })) === null, 'a mayor changes what was added under them, not before them')
check(mayTakeAway(['Mayor'], town, entry({ madeUnder: 'Before' })) && !mayTakeAway(['Baker'], town, entry()), 'a mayor may take away anything; a resident only their own')
check(changeLevel(['Baker'], town, entry({ owner: 'Baker' })) === 'words' && changeLevel(['Gone'], town, entry({ mine: true })) === null && mayTakeAway(['Gone'], town, entry({ mine: true })), 'an owner has the words; who left the town only takes theirs away')
check(ownerStanding('Baker', town, false) === 'owner' && ownerStanding('Gone', town, false) === 'former' && ownerStanding('Baker', null, false) === 'former' && ownerStanding('Baker', undefined, false) === 'unknown', 'an owner who left, or whose town fell, is a former one')
check(ownerStanding('Envoy', town, true) === 'owner' && ownerStanding('Envoy', null, true) === 'former' && changeLevel(['Envoy'], town, entry({ owner: 'Envoy', ownerOutside: true })) === 'words' && changeLevel(['Envoy'], town, entry({ owner: 'Envoy' })) === null, 'an owner named from outside stays one while the town stands')
check(changeLevel(['Keeper'], town, entry({ keepsOwner: true })) === 'words' && changeLevel([], null, entry({ keepsOwner: true })) === null && !mayTakeAway(['Keeper'], town, entry({ keepsOwner: true })), 'whoever keeps the company that owns a place has its words, wherever they live, while the town stands')
check(!mayAddPhotos({ role: 'player' }) && mayAddPhotos({ role: 'player', photographer: true }) && mayAddPhotos({ role: 'resident' }) && !mayAddPhotos({ role: 'player', photographer: true, mapBarred: true }), 'photos need an admin’s word from those who signed themselves up')

const payload = await getPayload({ config })
const stamp = Date.now().toString(36)
const undo: (() => Promise<unknown>)[] = []
const PASSWORD = `test-${stamp}-password`

try {
  const world = (await worldReading())?.value
  if (!world) throw new Error('No reading of the world: is the map answering?')
  const { docs: ours } = await payload.find({ collection: 'towns', where: { azanian: { equals: true } }, limit: 0, pagination: false, depth: 0 })
  const ourKeys = new Set(ours.map(({ townyId }) => townyId))
  const roomy = (candidate: WorldTown) => candidate.kind === 'town' && candidate.id && candidate.home && candidate.ruler && candidate.people.length > 4 && candidate.claims.some((claim) => claim.x.length > 3)
  const java = (candidate: WorldTown) => candidate.people.filter((name) => name !== candidate.ruler && !name.startsWith('.'))
  const [abroad, other] = world.towns.filter((candidate) => roomy(candidate) && !ourKeys.has(candidate.id!) && candidate.nation && java(candidate).length > 2)
  const home = world.towns.find((candidate) => roomy(candidate) && ourKeys.has(candidate.id!) && java(candidate).length > 1)
  if (!abroad || !other || !home) throw new Error('The world has no fitting towns to test with.')

  const make = async (username: string, data: Partial<User>) => {
    const doc = await payload.create({
      collection: 'users',
      data: { username: `${username}-${stamp}`, password: PASSWORD, name: username, role: 'player', ...data } as never,
      depth: 0,
    })
    undo.unshift(() => payload.delete({ collection: 'users', id: doc.id }))
    return { ...doc, collection: 'users' as const }
  }
  type Asker = Awaited<ReturnType<typeof make>>
  const named = (name: string) => (name.startsWith('.') ? { bedrockName: name } : { minecraftName: name })
  const mayor = await make('mayor', named(abroad.ruler!))
  const baker = await make('baker', named(java(abroad)[0]))
  const neighbour = await make('neighbour', named(java(abroad)[1]))
  const stranger = await make('stranger', named(java(other)[0]))
  const nobody = await make('nobody', {})
  const barred = await make('barred', { ...named(java(abroad)[2]), mapBarred: true })
  const citizen = await make('citizen', named(java(home)[0]))
  const admin = await make('admin', { role: 'admin' })
  const editor = await make('editor', { role: 'editor' })

  // ── Members ────────────────────────────────────────────────────────────────
  const member = async (user: Asker) => isMemberFor(await createLocalReq({ user }, payload))
  check(await member(citizen), 'a player who lives in one of Azania’s towns is a member')
  check(!(await member(baker)) && !(await member(nobody)), 'a player from abroad, or of no name, isn’t')

  // ── Adding ─────────────────────────────────────────────────────────────────
  const at = (home: Point) => ({ x: home[0], z: home[1] })
  const add = async (user: Asker, where: Point, more: object = {}) => {
    const doc = await payload.create({
      collection: 'places',
      data: { name: `Test ${stamp}`, category: 'shop', point: at(where), ...more } as never,
      user,
      overrideAccess: false,
      depth: 0,
    })
    undo.unshift(() => payload.delete({ collection: 'places', id: doc.id, trash: true }))
    return doc
  }
  const change = (user: Asker, id: number, data: object, trash = false) =>
    payload.update({ collection: 'places', id, data: data as never, user, overrideAccess: false, depth: 0, trash })
  const raw = (id: number) => payload.findByID({ collection: 'places', id, depth: 0, trash: true })

  const bakery = await add(baker, abroad.home!, { owner: 'Somebody', photos: [], addedBy: 'Somebody', createdAt: '2020-01-01T00:00:00.000Z' })
  const kept = await raw(bakery.id)
  check(kept.townKey === abroad.id && kept.town == null && kept.addedBy === java(abroad)[0] && kept.madeUnder === abroad.ruler, 'a resident adds in their town abroad: its town, its mayor and their name go with it')
  check(kept.createdAt > '2026' && (await change(baker, bakery.id, { createdAt: '2020-01-01T00:00:00.000Z' })).createdAt === kept.createdAt, 'nor when it was made')
  check(!kept.owner, 'nobody makes themselves the owner by saying so')
  check(await refused(add(baker, other.home!), 403), 'not in someone else’s town')
  check(await refused(add(nobody, abroad.home!), 403), 'not without a player’s name')
  check(await refused(add(barred, abroad.home!), 403), 'not when kept from the map')
  const ourShop = await add(citizen, home.home!)
  check((await raw(ourShop.id)).town != null, 'a resident of one of Azania’s towns adds there, without a rank')

  // ── Changing ───────────────────────────────────────────────────────────────
  check((await change(baker, bakery.id, { name: 'Bakery' })).name === 'Bakery', 'whoever added it changes it')
  check(await refused(change(neighbour, bakery.id, { name: 'Mine' }), 403), 'a neighbour doesn’t')
  check(await refused(change(stranger, bakery.id, { name: 'Mine' }), 403), 'nor a stranger')
  check((await change(mayor, bakery.id, { name: 'Town bakery' })).name === 'Town bakery', 'the mayor does')
  check(await refused(change(baker, bakery.id, { point: at(other.home!) }), 403), 'it can’t be moved into another town')
  await payload.db.updateOne({ collection: 'places', id: bakery.id, data: { madeUnder: 'SomeoneBefore' } })
  check(await refused(change(mayor, bakery.id, { name: 'Conquered' }), 403), 'a mayor who came after doesn’t rewrite it')

  // ── Owning ─────────────────────────────────────────────────────────────────
  const own = async (user: Asker, act: string, whose?: string | number) => changeOwnership(await createLocalReq({ user }, payload), bakery.id, { act, ...(typeof whose === 'number' ? { company: whose } : { player: whose }) } as never)
  check(await refused(own(stranger, 'ask'), 403), 'a stranger can’t say it’s theirs')
  check((await own(neighbour, 'ask')).ownerAsked === java(abroad)[1], 'a resident can')
  check(await refused(own(neighbour, 'grant'), 403), 'but not confirm it')
  check((await own(mayor, 'grant')).owner === java(abroad)[1], 'the mayor confirms it')
  const worded = await change(neighbour, bakery.id, { name: 'Neighbour’s', hours: 'Evenings', underConstruction: true, category: 'bank', point: at(other.home!) })
  check(worded.name === 'Neighbour’s' && worded.hours === 'Evenings' && worded.underConstruction === true && worded.category === 'shop' && worded.point.x === abroad.home![0], 'the owner writes its words and nothing else')
  check(await refused(change(neighbour, bakery.id, { deletedAt: new Date().toISOString() }), 403), 'and can’t take it away')
  check(await refused(own(stranger, 'grant', java(other)[0]), 403) && (await refused(own(neighbour, 'grant', java(other)[0]), 403)), 'only the mayor gives it to someone from elsewhere')
  const envoy = await own(mayor, 'grant', java(other)[0].toUpperCase())
  check(envoy.owner === java(other)[0] && envoy.ownerOutside, 'the mayor does, in any case, and it’s spelt as the map spells it')
  check((await change(stranger, bakery.id, { name: 'Embassy', category: 'bank' })).name === 'Embassy' && (await raw(bakery.id)).category === 'shop', 'who writes its words from there, and nothing else')
  check((await refused(change(stranger, bakery.id, { ownerOutside: false, deletedAt: new Date().toISOString() }), 403)) && (await refused(add(stranger, abroad.home!), 403)), 'takes nothing away and adds nothing')
  check((await own(mayor, 'grant', 'Nobody_Knows')).owner === 'Nobody_Knows' && (await refused(own(mayor, 'grant', 'not a name'), 400)), 'someone in no town may be named, a sentence may not')
  check(await refused(change(stranger, bakery.id, { name: 'Still' }), 403), 'and whoever had it before has it no more')
  const local = await own(mayor, 'grant', java(abroad)[1])
  check(local.owner === java(abroad)[1] && !local.ownerOutside, 'a resident named after is a resident')
  await change(neighbour, bakery.id, { name: 'Neighbour’s' })
  check((await own(neighbour, 'release')).owner === null, 'the owner can give it up')

  // ── A company as the owner ─────────────────────────────────────────────────
  const register = async (name: string, keeper: number | null, state = 'registered') => {
    const doc = await payload.create({ collection: 'companies', data: { name: `${name} ${stamp}`, state, keeper } as never, depth: 0 })
    undo.unshift(() => payload.delete({ collection: 'companies', where: { id: { equals: doc.id } } }))
    return doc.id
  }
  const house = await register('Bread House', stranger.id)
  const corner = await register('Corner Shops', neighbour.id)
  const [shut, azeegles] = [await register('Shut', stranger.id, 'closed'), await register('Nobody’s Own', null)]
  const now = async () => {
    const place = await raw(bakery.id)
    return { owner: place.owner ?? null, company: place.companyOwns ? place.company : null, linked: place.company ?? null, asked: place.ownerAsked ?? null, askedFor: place.companyAsked ?? null }
  }
  check(await refused(own(stranger, 'ask', house), 403), 'who lives elsewhere can’t ask for a company of theirs')
  check(await refused(own(neighbour, 'ask', house), 403), 'nor a resident for one somebody else keeps')
  await own(neighbour, 'ask', corner)
  check((await now()).askedFor === corner && (await now()).company === null && (await refused(own(baker, 'ask'), 409)), 'a resident asks for a company they keep, and others wait')
  await own(mayor, 'decline')
  check((await now()).asked === null && (await now()).askedFor === null, 'the mayor may say no')
  await own(neighbour, 'ask', corner)
  await own(mayor, 'grant')
  check((await now()).company === corner && (await now()).owner === null && (await now()).asked === null, 'or yes: the company owns it, and no player')
  const byKeeper = await change(neighbour, bakery.id, { name: 'Corner bakery', company: null, category: 'bank' })
  check(byKeeper.name === 'Corner bakery' && byKeeper.category === 'shop' && byKeeper.company === corner && byKeeper.companyOwns === true, 'its keeper writes the place’s words, and an edit doesn’t change whose it is')
  check((await refused(own(stranger, 'release'), 403)) && (await refused(change(stranger, bakery.id, { name: 'Mine' }), 403)), 'nobody else does')
  await payload.update({ collection: 'companies', id: corner, data: { keeper: stranger.id } })
  check((await change(stranger, bakery.id, { name: 'Handed on' })).name === 'Handed on' && (await refused(change(neighbour, bakery.id, { name: 'Mine' }), 403)), 'handed on, a company takes its places along')
  await payload.update({ collection: 'companies', id: corner, data: { state: 'closed' } })
  check(await refused(change(stranger, bakery.id, { name: 'Closed' }), 403), 'closed, it has no say')
  await payload.update({ collection: 'companies', id: corner, data: { state: 'registered', keeper: neighbour.id } })
  await payload.update({ collection: 'users', id: neighbour.id, data: { mapBarred: true } })
  const barredKeeper = { ...neighbour, mapBarred: true }
  check((await refused(change(barredKeeper, bakery.id, { name: 'Barred' }), 403)) && (await refused(own(barredKeeper, 'release'), 403)), 'nor has a keeper who’s kept from the map')
  await payload.update({ collection: 'users', id: neighbour.id, data: { mapBarred: false } })
  check((await refused(own(neighbour, 'grant', house), 403)) && (await refused(own(mayor, 'grant', shut), 404)) && (await refused(own(mayor, 'grant', azeegles), 403)), 'only the mayor names one, in the register, and kept by somebody')
  await own(mayor, 'grant', house)
  check((await now()).company === house && (await change(stranger, bakery.id, { name: 'Bread House' })).name === 'Bread House', 'from anywhere')
  await own(mayor, 'grant', java(abroad)[1])
  check((await now()).owner === java(abroad)[1] && (await now()).linked === null, 'given to a player after it, it isn’t the company’s shop either')
  await own(admin, 'grant', azeegles)
  check((await now()).company === azeegles, 'an admin names one nobody keeps')
  await own(mayor, 'clear')
  check((await now()).company === null && (await now()).linked === null, 'the mayor may say it’s nobody’s')
  await own(mayor, 'grant', house)
  await own(stranger, 'release')
  check((await now()).company === null && (await now()).linked === null, 'its keeper may give it up')
  await own(neighbour, 'ask', corner)
  await payload.delete({ collection: 'companies', id: corner })
  check((await now()).asked === null, 'a company gone from the register isn’t asked for any more')
  await own(mayor, 'grant', house)
  await payload.delete({ collection: 'companies', id: house })
  check(!(await raw(bakery.id)).companyOwns && (await now()).linked === null, 'nor owns anything')
  const next = await register('Next', baker.id)
  await payload.db.updateOne({ collection: 'places', id: bakery.id, data: { madeUnder: abroad.ruler } })
  await change(baker, bakery.id, { company: next, companyOwns: true })
  await change(baker, bakery.id, { companyOwns: true })
  await payload.db.updateOne({ collection: 'places', id: bakery.id, data: { madeUnder: 'SomeoneBefore' } })
  check((await now()).linked === next && (await now()).company === null, 'and a shop linked to another isn’t that one’s until the mayor says so')
  await change(admin, bakery.id, { companyOwns: true, owner: 'Somebody' })
  check((await now()).company === next && (await now()).owner === null, 'an admin sets it: one owner, never two')
  await change(admin, bakery.id, { owner: java(abroad)[1] })
  check((await now()).owner === java(abroad)[1] && (await now()).company === null && (await now()).linked === next, 'whichever they name last')
  await payload.db.updateOne({ collection: 'places', id: bakery.id, data: { company: null } })
  check(await refused(change(editor, bakery.id, { company: next, companyOwns: true }), 403), 'an editor puts nobody else’s company on a place')
  check(await refused(own(editor, 'grant', azeegles), 403), 'nor one nobody keeps')
  await change(admin, bakery.id, { company: next, companyOwns: true })
  check((await change(editor, bakery.id, { name: 'Tidied' })).company === next && (await now()).company === next, 'but may still tidy a place that has one')
  await change(editor, bakery.id, { owner: java(abroad)[1] })
  check((await now()).owner === java(abroad)[1] && (await now()).company === null, 'and say whose it is: one owner, never two')
  await change(neighbour, bakery.id, { name: 'Neighbour’s' })
  await own(neighbour, 'release')

  // ── Describing a town ──────────────────────────────────────────────────────
  const said = async (user: Asker, town: Parameters<typeof describe>[1], text: string) => describe(await createLocalReq({ user }, payload), town, text)
  const theirTown = { kind: 'abroad-town' as const, id: abroad.id!, slug: 'x' }
  const theRow = async () => (await payload.find({ collection: 'abroad-photos', where: { key: { equals: abroad.id } }, depth: 0 })).docs[0]
  undo.unshift(() => payload.delete({ collection: 'abroad-photos', where: { key: { equals: abroad.id } } }))
  check((await refused(said(baker, theirTown, 'Mine'), 403)) && (await refused(said(stranger, theirTown, 'Mine'), 403)) && (await refused(said(nobody, theirTown, 'Mine'), 403)), 'a town’s description isn’t a resident’s or a stranger’s to write')
  check((await said(mayor, theirTown, '  A quiet harbour. ')).about === 'A quiet harbour.' && (await theRow()).about === 'A quiet harbour.' && (await theRow()).aboutBy === mayor.id, 'its mayor writes it, in any nation')
  check(await refused(said(mayor, theirTown, 'x'.repeat(601)), 400), 'in 600 characters')
  check(await refused(said(mayor, { ...theirTown, id: other.id! }, 'Mine'), 403), 'and no other town’s')
  await payload.update({ collection: 'users', id: mayor.id, data: { mapBarred: true } })
  check(await refused(said({ ...mayor, mapBarred: true }, theirTown, 'Again'), 403), 'not when kept from the map')
  await payload.update({ collection: 'users', id: mayor.id, data: { mapBarred: false } })
  const photographer = await make('photographer', { ...named(java(abroad)[1]), photographer: true })
  await payload.update({ collection: 'abroad-photos', id: (await theRow()).id, data: { about: 'Rude', photos: [] } as never, user: photographer, overrideAccess: false })
  check((await theRow()).about === 'A quiet harbour.', 'who sets its photos doesn’t set its words with them')
  check(await refused(payload.delete({ collection: 'abroad-photos', id: (await theRow()).id, user: photographer, overrideAccess: false }), 409), 'nor takes them away with the photos')
  const seen = await payload.find({ collection: 'abroad-photos', where: { key: { equals: abroad.id } }, overrideAccess: false, depth: 0 })
  check(seen.docs[0].about === 'A quiet harbour.' && seen.docs[0].aboutBy === undefined, 'everyone reads it, staff alone whose account wrote it')
  check((await said(admin, theirTown, '')).about === null, 'staff clear it')
  const ourTown = ours.find(({ townyId }) => townyId === home.id)!
  const before = ourTown.about ?? null
  undo.unshift(() => payload.update({ collection: 'towns', id: ourTown.id, data: { about: before } }))
  const ourMayor = await make('ourmayor', named(ourTown.ruler!))
  check((await said(ourMayor, { kind: 'town', id: ourTown.id }, 'Ours.')).about === 'Ours.' && (await refused(said(citizen, { kind: 'town', id: ourTown.id }, 'Mine'), 403)), 'the same in Azania’s towns')

  // ── Taking away, and back ──────────────────────────────────────────────────
  const away = () => ({ deletedAt: new Date().toISOString() })
  const visible = async (user: Asker | null, trash = true) =>
    (await payload.find({ collection: 'places', where: { id: { equals: bakery.id } }, trash, ...(user ? { user } : {}), overrideAccess: false, depth: 0 })).docs.length === 1
  check(await refused(change(stranger, bakery.id, away()), 403), 'a stranger takes nothing away')
  check(await refused(payload.delete({ collection: 'places', id: bakery.id, user: baker, overrideAccess: false })), 'nobody but staff deletes for good')
  await change(mayor, bakery.id, { ...away(), name: 'Slipped in' })
  const gone = await raw(bakery.id)
  check(Boolean(gone.deletedAt) && gone.name === 'Neighbour’s' && gone.keepInTrash === true, 'the mayor takes it away as it was, and it’s kept for good')
  check(!(await visible(null)) && !(await visible(stranger)) && (await visible(baker)) && (await visible(mayor)) && !(await visible(baker, false)), 'the trash is seen by whoever added it and took it away alone')
  check(await refused(change(baker, bakery.id, { deletedAt: null }, true), 403), 'what a mayor hid isn’t put back over their head')
  await change(mayor, bakery.id, { deletedAt: null }, true)
  check((await visible(null)) && (await raw(bakery.id)).keepInTrash === false, 'the mayor puts it back')
  await change(baker, bakery.id, away())
  check((await raw(bakery.id)).keepInTrash === false, 'whoever added it takes it away')
  await change(baker, bakery.id, { deletedAt: null }, true)
  check(await visible(null), 'and puts it back')

  // ── Lines and outlines ─────────────────────────────────────────────────────
  const [hx, hz] = abroad.home!
  const outline: Point[] = [[hx, hz], [hx + 2, hz], [hx + 2, hz + 2]]
  const shed = await add(baker, abroad.home!, { outline })
  const path = await payload.create({ collection: 'roads', data: { kind: 'path', line: [[hx, hz], [hx + 3, hz]] } as never, user: baker, overrideAccess: false, depth: 0 })
  undo.unshift(() => payload.delete({ collection: 'roads', id: path.id, trash: true }))
  const lines = async () => {
    const [place, road] = await Promise.all([raw(shed.id), payload.findByID({ collection: 'roads', id: path.id, depth: 0, trash: true })])
    return JSON.stringify([place.outline, road.line]) === JSON.stringify([outline, path.line])
  }
  await change(baker, shed.id, { name: 'Shed' })
  check(await lines(), 'a new name alone leaves an outline as it was')
  const road = (data: object, trash = false) => payload.update({ collection: 'roads', id: path.id, data: data as never, user: baker, overrideAccess: false, depth: 0, trash })
  await change(baker, shed.id, away())
  await road(away())
  check(await lines(), 'so does taking it away')
  await change(baker, shed.id, { deletedAt: null }, true)
  await road({ deletedAt: null }, true)
  check(await lines(), 'and putting it back')

  // ── A day's most ───────────────────────────────────────────────────────────
  let added = 0
  for (; added < 40; added++) if (await add(neighbour, abroad.home!).then(() => false, (error: { status?: number }) => error.status === 429)) break
  check(added === 30, `someone without a rank adds thirty a day (${added})`)

  // ── Undoing someone's work ─────────────────────────────────────────────────
  await payload.db.updateOne({ collection: 'places', id: bakery.id, data: { madeUnder: abroad.ruler } })
  const since = new Date()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await change(mayor, shed.id, { name: 'Rubbish' })
  const junk = await add(mayor, abroad.home!)
  await change(mayor, bakery.id, { name: 'Rubbish' })
  const undone = await undoWork(payload, mayor.id, since, admin.id)
  check(undone.removed === 1 && undone.reverted === 2 && (await lines()) && Boolean((await raw(junk.id)).deletedAt) && (await raw(bakery.id)).name === 'Neighbour’s', 'an account’s work is undone, and nobody else’s')

  // ── An invitation that names its player ────────────────────────────────────
  const inviteFor = async (data: object) => {
    const made = await payload.create({ collection: 'invites', data: { most: 1, expiresAt: new Date(Date.now() + 60_000).toISOString(), ...data }, user: admin, overrideAccess: false })
    undo.unshift(() => payload.delete({ collection: 'invites', id: made.id }))
    return made
  }
  const accountCalled = async (username: string) => {
    const [account] = (await payload.find({ collection: 'users', where: { username: { equals: username } }, depth: 0 })).docs
    if (account) undo.unshift(() => payload.delete({ collection: 'users', id: account.id }).catch(() => null))
    return account
  }
  const vouched = `V_${stamp}`.slice(0, 16)
  const forOne = await inviteFor({ player: ` ${vouched} `, most: 5 })
  check(forOne.player === vouched && forOne.most === 1 && forOne.note === vouched, 'an invitation that names a player is for one, and is called after them')
  check(await refused(inviteFor({})), 'one that names nobody says who it’s for')
  check(await refused(inviteFor({ player: 'no such name!' })), 'a name no player could have is refused')
  check(await refused(payload.create({ collection: 'invites', data: { note: 'x', most: 1, expiresAt: new Date().toISOString() }, user: mayor, overrideAccess: false })), 'only admins invite')
  const mine = { username: `vouched-${stamp}`, password: PASSWORD, confirm: PASSWORD }
  check(!(await acceptInvite(payload, { code: 'nonsense-code', ...mine })).ok, 'no account without an invitation')
  const asPlayer = await acceptInvite(payload, { code: forOne.code!, ...mine, username: vouched })
  check(!asPlayer.ok && Boolean(asPlayer.errors?.username), 'nor with the player’s name to sign in by')
  // Twice in the same moment, under two sign-in names, and as somebody else: one account, for the player named.
  const both = await Promise.all([
    acceptInvite(payload, { code: forOne.code!, ...mine, name: 'Somebody_Else' }),
    acceptInvite(payload, { code: forOne.code!, ...mine, username: `${mine.username}-2` }),
  ])
  const theirs = [await accountCalled(mine.username), await accountCalled(`${mine.username}-2`)].filter(Boolean)
  check(both.filter(({ ok }) => ok).length === 1 && theirs.length === 1, 'an invitation for one makes one account, however fast it’s asked')
  const taken = `twin-${stamp}`
  const twins = await inviteFor({ note: `Twins ${stamp}`, most: 2 })
  const pair = await Promise.allSettled([1, 2].map(() => acceptInvite(payload, { code: twins.code!, ...mine, username: taken, name: 'Says_So' })))
  await accountCalled(taken)
  check(pair.filter((one) => one.status === 'fulfilled' && one.value.ok).length === 1 && (await payload.findByID({ collection: 'invites', id: twins.id, depth: 0 })).used === 1, 'a form sent twice makes one account and takes one place')
  check(theirs[0]?.minecraftName === vouched && theirs[0].role === 'player' && !theirs[0].bedrockName, 'with the name the admin gave, whatever the form says, and a player’s access')
  check(!(await acceptInvite(payload, { code: forOne.code!, ...mine, username: `${mine.username}-3` })).ok, 'and is used up')
  check(await refused(inviteFor({ player: vouched.toLowerCase() })), 'nobody is invited who has an account, in any case')
  const phone = await inviteFor({ player: `.P${stamp}`.slice(0, 16) })
  check((await acceptInvite(payload, { code: phone.code!, ...mine, username: `phone-${stamp}` })).ok && (await accountCalled(`phone-${stamp}`))?.bedrockName === phone.player, 'a name with a dot goes on as the Bedrock one')
  const open = await inviteFor({ note: `Open ${stamp}`, most: 3 })
  const nameless = await acceptInvite(payload, { code: open.code!, ...mine, username: `open-${stamp}` })
  check(!nameless.ok && Boolean(nameless.errors?.name), 'an invitation that names nobody asks who they are')
  check((await acceptInvite(payload, { code: open.code!, ...mine, username: `open-${stamp}`, name: 'Says_So' })).ok, 'and makes an account')
  const saidSo = await accountCalled(`open-${stamp}`)
  check(saidSo?.name === 'Says_So' && !saidSo.minecraftName && !saidSo.bedrockName, 'but only says the name: the player isn’t theirs until an admin confirms it')
  const waits = async (username: string) => (await claimants(payload)).find((one) => one.username === username)
  const first = await waits(`open-${stamp}`)
  check(/^[2-9A-Z]{5}$/.test(first?.code ?? '') && first?.player === 'Says_So' && first.code === saidSo?.claimCode, 'it gets a code to post, and waits')
  const everyone = await claimants(payload)
  check(
    [first!.code, first!.code.toLowerCase(), `I’m Says_So on Rulercraft: https://azania.example/confirm/${first!.code}`, `#${first!.code}.`, `open-${stamp}`].every((said) => findClaimant(everyone, said)?.id === first!.id),
    'it’s found by the code in any message, or by the sign-in name alone',
  )
  check(!findClaimant(everyone, 'nobody here') && !findClaimant(everyone, '') && !findClaimant(everyone, `it’s open-${stamp} here`), 'and by nothing else')
  const asSelf = { ...saidSo!, collection: 'users' as const }
  await payload.update({ collection: 'users', id: saidSo!.id, data: { claim: 'Forged', claimCode: 'AAAAA', minecraftName: 'Forged' } as never, user: asSelf, overrideAccess: false })
  const still = await accountCalled(`open-${stamp}`)
  check(still?.claim === 'Says_So' && still.claimCode === first!.code && !still.minecraftName, 'nobody writes their own code, or puts the player on themselves')
  check((await payload.find({ collection: 'users', where: { claimCode: { exists: true } }, user: asSelf, overrideAccess: false })).docs.every(({ id }) => id === saidSo!.id), 'nor sees who else waits')
  check((await acceptInvite(payload, { code: open.code!, ...mine, username: `rival-${stamp}`, name: 'says_so' })).ok, 'two may say they’re the same player')
  const rival = await accountCalled(`rival-${stamp}`)
  // The form sent twice above said this name, too.
  check((await waits(`rival-${stamp}`))?.rivals === 2 && (await waits(`open-${stamp}`))?.rivals === 2 && !(await waits(taken))?.taken, 'and the admin is told of it')
  check(!(await sayWho(payload, rival!, 'no such name!')).ok && !(await sayWho(payload, rival!, vouched)).ok, 'nobody says a name no player could have, or one with an account')
  check((await sayWho(payload, rival!, '.Pocket_1')).ok && (await accountCalled(`rival-${stamp}`))?.claimCode !== rival!.claimCode && !(await confirmClaim(payload, rival!.claimCode!)).ok, 'another name gets another code, and the one before is void')
  check((await confirmClaim(payload, first!.code)).ok, 'an admin confirms the code')
  const settled = await accountCalled(`open-${stamp}`)
  check(settled?.minecraftName === 'Says_So' && !settled.claim && !settled.claimCode && !(await waits(`open-${stamp}`)), 'then the player is theirs, and nothing waits')
  const late = await waits(taken)
  check(late?.taken === true && late.rivals === 0 && !(await confirmClaim(payload, late.code)).ok, 'and nobody else can be confirmed as that player')
  check(!(await confirmClaim(payload, first!.code)).ok && !(await sayWho(payload, settled!, 'Someone')).ok, 'once only, and the name isn’t theirs to change')
  const pocket = await accountCalled(`rival-${stamp}`)
  check((await refuseClaim(payload, pocket!.claimCode!)).ok && !(await waits(`rival-${stamp}`)) && (await accountCalled(`rival-${stamp}`))?.minecraftName == null, 'one turned down keeps the account, without a player')
  await sayWho(payload, (await accountCalled(`rival-${stamp}`))!, '.Pocket_1')
  await payload.update({ collection: 'users', id: pocket!.id, data: { bedrockName: 'Pocket_1' } })
  const byHand = await accountCalled(`rival-${stamp}`)
  check(byHand?.bedrockName === '.Pocket_1' && !byHand.claimCode && !byHand.claim, 'a name an admin enters by hand settles it, too')
  await payload.update({ collection: 'invites', id: open.id, data: { closed: true } })
  check(!(await acceptInvite(payload, { code: open.code!, ...mine, username: `late-${stamp}`, name: 'Says_So' })).ok, 'a closed one makes no more')

  // ── The walk ───────────────────────────────────────────────────────────────
  const invite = await payload.create({ collection: 'invites', data: { note: `Test ${stamp}`, most: 1, expiresAt: new Date(Date.now() + 60_000).toISOString() } })
  undo.unshift(() => payload.delete({ collection: 'invites', id: invite.id }))
  const player = `T_${stamp}`.slice(0, 16)
  undo.unshift(() => payload.delete({ collection: 'walks', where: { key: { equals: player.toLowerCase() } } }))
  let where: Point = [100, 200]
  let clock = Date.now()
  let online = true
  const tools: Tools = {
    read: async () => ({ at: ++clock, online: 1, players: online ? [{ name: player, x: where[0], y: 64, z: where[1], health: 20, armor: 0 }] : [] }),
    wait: async () => {},
  }
  const walk = async (purpose: 'join' | 'link' | 'reset', more: object = {}) => {
    const begun = await beginWalk(payload, { purpose, player: player.toLowerCase(), code: invite.code!, ...more }, tools)
    if (!begun.ok) return begun
    let now = begun.walk
    while (now.spot) {
      where = now.spot
      const step = await arrive(payload, now.token, tools)
      if (!step.ok) return step
      now = step.walk
    }
    return { ok: true as const, walk: now }
  }
  check(WALKS_ON || (await beginWalk(payload, { purpose: 'reset', player })).ok === false, 'while walks are off, none is begun')
  check(!(await beginWalk(payload, { purpose: 'join', player, code: 'nonsense-code' }, tools)).ok, 'no walk to join without an invitation')
  online = false
  check(!(await beginWalk(payload, { purpose: 'join', player, code: invite.code! }, tools)).ok, 'nor for a player who isn’t online')
  online = true
  const begun = await beginWalk(payload, { purpose: 'join', player, code: invite.code! }, tools)
  if (!begun.ok) throw new Error(begun.message)
  check(!(await arrive(payload, begun.walk.token, tools)).ok, 'standing still proves nothing')
  const form = { username: `walker-${stamp}`, password: PASSWORD, confirm: PASSWORD }
  check(!(await finishJoin(payload, { token: begun.walk.token, ...form })).ok, 'no account before the walk is done')
  const walked = await walk('join')
  if (!walked.ok) throw new Error(walked.message)
  const named2 = await finishJoin(payload, { token: walked.walk.token, ...form, username: player })
  check(!named2.ok && Boolean(named2.errors?.username), 'the sign-in name isn’t the player’s')
  const joined = await finishJoin(payload, { token: walked.walk.token, ...form })
  check(joined.ok, 'the walk done, an account is made')
  const found = (await payload.find({ collection: 'users', where: { username: { equals: form.username } }, depth: 0 })).docs[0]
  undo.unshift(() => payload.delete({ collection: 'users', id: found.id }))
  check(found.role === 'player' && found.minecraftName === player, 'for the player as the server spells them, and nothing more')
  check(!(await finishJoin(payload, { token: walked.walk.token, ...form, username: `again-${stamp}` })).ok, 'a walk is good once')
  check(!(await beginWalk(payload, { purpose: 'join', player, code: invite.code! }, tools)).ok, 'an invitation for one is used up by one')
  for (let i = 0; i < 6; i++) await payload.login({ collection: 'users', data: { username: form.username, password: 'wrong' } }).catch(() => null)
  const back = await walk('reset')
  if (!back.ok) throw new Error(back.message)
  const reset = await finishReset(payload, { token: back.walk.token, password: `${PASSWORD}-2`, confirm: `${PASSWORD}-2` })
  check(reset.ok && reset.username === form.username, 'the same walk resets a lost password, and says the sign-in name')
  check(Boolean((await payload.login({ collection: 'users', data: { username: form.username, password: `${PASSWORD}-2` } }).catch(() => null))?.token), 'which signs in, the lock lifted')
  await payload.update({ collection: 'users', id: found.id, data: { role: 'editor' } })
  const staff = await walk('reset')
  check(staff.ok && !(await finishReset(payload, { token: staff.walk.token, password: PASSWORD, confirm: PASSWORD })).ok, 'but never for staff')
  const link = await walk('link', { user: nobody.id })
  check(link.ok && !(await finishLink(payload, { token: link.walk.token, user: nobody.id })).ok, 'a player on one account doesn’t go on another')
  await payload.update({ collection: 'users', id: found.id, data: { minecraftName: null } })
  check(link.ok && !(await finishLink(payload, { token: link.walk.token, user: stranger.id })).ok && (await finishLink(payload, { token: link.walk.token, user: nobody.id })).ok, 'a name goes on the account that walked for it')
  let many = true
  for (let i = 0; i < 7; i++) many = (await beginWalk(payload, { purpose: 'reset', player }, tools)).ok
  check(!many, 'only so many walks a day')

  // ── What the walk may not be asked through the API ─────────────────────────
  check(await refused(payload.find({ collection: 'walks', user: baker, overrideAccess: false })), 'nobody reads the walks')
  check(await refused(payload.find({ collection: 'invites', user: baker, overrideAccess: false })), 'nor a player the invitations')
  const selfMade = await payload
    .update({ collection: 'users', id: baker.id, data: { role: 'admin', photographer: true, minecraftName: abroad.ruler, cartography: 'world', mapBarred: false } as never, user: baker, overrideAccess: false, depth: 0 })
    .catch(() => null)
  const same = await payload.findByID({ collection: 'users', id: baker.id, depth: 0 })
  check(same.role === 'player' && !same.photographer && same.minecraftName === java(abroad)[0] && same.cartography !== 'world' && selfMade !== undefined, 'a player raises nothing about their own account')
} finally {
  for (const step of undo) await step().catch((error: unknown) => console.log('left behind:', (error as Error).message))
}

if (!failed) {
  process.exitCode = 0
  console.log('\nAll good.')
}
process.exit()
