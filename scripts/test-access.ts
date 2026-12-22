/**
 * What each kind of account may read, asked of Payload as that account: a
 * visitor, a guest without grants, a resident who drafts, a Times publisher,
 * an editor and an admin. Runs on the seeded development database (`pnpm
 * seed` first), in SQLite only, and takes away what it adds.
 *
 *   pnpm test:access
 */
import config from '@payload-config'
import { getPayload, type Where } from 'payload'

import type { User } from '../src/payload-types'

if (process.env.DATABASE_ADAPTER === 'postgres' || process.env.VERCEL) throw new Error('Only on the development database.')

// Until it has run to its end: one cut short is no pass.
process.exitCode = 1

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

const payload = await getPayload({ config })
const stamp = Date.now().toString(36)
const undo: (() => Promise<unknown>)[] = []

const account = async (username: string) => {
  const { docs } = await payload.find({ collection: 'users', where: { username: { equals: username } }, limit: 1, depth: 0 })
  if (!docs[0]) throw new Error(`No account ${username}: run pnpm seed first.`)
  return { ...docs[0], collection: 'users' as const }
}
type Asker = (User & { collection: 'users' }) | null

try {
  const make = async (role: 'guest' | 'player' | 'resident', name: string, contextAccess: User['contextAccess'] = []) => {
    const doc = await payload.create({
      collection: 'users',
      data: { username: `${name}-${stamp}`, password: `test-${stamp}-password`, name, role, contextAccess },
      depth: 0,
    })
    undo.unshift(() => payload.delete({ collection: 'users', id: doc.id }))
    return { ...doc, collection: 'users' as const }
  }
  const context = async (slug: string, design: 'underground' | 'gazette') => {
    const doc = await payload.create({ collection: 'contexts', data: { name: `${slug} ${stamp}`, slug: `${slug}-${stamp}`, design } })
    undo.unshift(() => payload.delete({ collection: 'contexts', id: doc.id }))
    return doc
  }
  const rebels = await context('rebels', 'underground')
  const guest = await make('guest', 'guest')
  const writer = await make('resident', 'writer', [{ context: rebels.id, level: 'write' }])
  const printer = await make('resident', 'printer', [{ context: rebels.id, level: 'publish' }])
  const [resident, marlo, editor] = await Promise.all(['resident', 'marlo', 'keeper'].map(account))
  const { docs: admins } = await payload.find({ collection: 'users', where: { role: { equals: 'admin' } }, limit: 1, depth: 0 })
  const admin = { ...admins[0], collection: 'users' as const }

  const pen = await payload.create({
    collection: 'profiles',
    data: { name: 'The Moth', title: 'Printer’s devil', contexts: [rebels.id], owner: writer.id },
    depth: 0,
  })
  undo.unshift(() => payload.delete({ collection: 'profiles', id: pen.id }))
  const leaflet = await payload.create({
    collection: 'articles',
    data: { title: `Leaflet ${stamp}`, context: rebels.id, author: writer.id, _status: 'published' } as never,
    depth: 0,
  })
  undo.unshift(() => payload.delete({ collection: 'articles', id: leaflet.id }))

  // ── Past saves ─────────────────────────────────────────────────────────────
  const versions = async (collection: 'articles' | 'pages' | 'places' | 'roads' | 'events', user: Asker, where?: Where) =>
    payload
      .findVersions({ collection, user, overrideAccess: false, limit: 0, pagination: false, depth: 0, where })
      .then(({ docs }) => docs as unknown as { id: number; version: { author?: unknown; context?: unknown; title?: string } }[])
      .catch(() => null)

  for (const collection of ['articles', 'pages', 'places', 'roads', 'events'] as const) {
    check((await versions(collection, null)) === null, `${collection}: a visitor reads no past saves`)
    check(!(await versions(collection, guest))?.length, `${collection}: a guest without grants reads no past saves`)
    check((await versions(collection, editor)) !== null && (await versions(collection, admin)) !== null, `${collection}: staff read them`)
  }
  check(((await versions('articles', admin))?.length ?? 0) > 5, 'there are past saves to hide')
  const own = (await versions('articles', resident)) ?? []
  check(own.length > 0 && own.every(({ version }) => version.author === resident.id), 'a resident who drafts reads the past saves of their own articles only')
  const times = (await versions('articles', marlo)) ?? []
  check(times.length > 0 && !times.some(({ version }) => version.title?.startsWith('Proposal')), 'a Times publisher doesn’t read the Government’s drafts')
  check(((await versions('articles', printer)) ?? []).length === 1, 'whoever publishes a paper reads its past saves')
  const someones = (await versions('articles', admin))![0].id
  const byId = await payload.findVersionByID({ collection: 'articles', id: String(someones), user: guest, overrideAccess: false }).catch(() => null)
  check(byId === null, 'a guest can’t fetch one past save by its number')

  // ── Drafts by the front door ───────────────────────────────────────────────
  const drafts = async (user: Asker) =>
    (await payload.find({ collection: 'articles', draft: true, user, overrideAccess: false, limit: 0, pagination: false, depth: 0 })).docs.filter(
      (doc) => doc._status === 'draft',
    )
  check((await drafts(guest)).length === 0 && (await drafts(null)).length === 0, 'neither a guest nor a visitor reads a draft')

  // ── Who wrote an unsigned article ──────────────────────────────────────────
  const articles = async (user: Asker, query: { where?: Where; sort?: string }) =>
    payload
      .find({ collection: 'articles', user, overrideAccess: false, limit: 0, pagination: false, depth: 0, ...query })
      .then(({ docs }) => docs.map((doc) => doc.id))
      .catch((): number[] => [])
  const counted = async (user: Asker, where: Where) =>
    payload.count({ collection: 'articles', user, overrideAccess: false, where }).then(({ totalDocs }) => totalDocs).catch(() => 0)
  const byWriter: Where = { author: { equals: writer.id } }
  check((await articles(guest, {})).includes(leaflet.id), 'the leaflet itself is for everyone')
  for (const [who, user] of [['a guest', guest], ['a resident', resident], ['a publisher elsewhere', marlo], ['a visitor', null]] as const) {
    check(!(await articles(user, { where: byWriter })).includes(leaflet.id), `${who} can’t find it by its writer`)
    check(!(await articles(user, { where: { or: [{ and: [{ 'author.username': { equals: writer.username } }] }] } })).includes(leaflet.id), `… nor by the writer’s username, nested`)
    check(!(await articles(user, { where: { author: { not_equals: writer.id } } })).includes(leaflet.id), '… nor by whom it isn’t by')
    check(!(await articles(user, { sort: '-author' })).includes(leaflet.id), '… nor by sorting')
    check((await counted(user, byWriter)) === 0, '… nor by counting')
  }
  for (const [who, user] of [['its writer', writer], ['its printer', printer], ['an editor', editor]] as const)
    check((await articles(user, { where: byWriter })).includes(leaflet.id), `${who} can`)
  check((await articles(guest, { where: { author: { equals: marlo.id } } })).length > 0, 'a signed paper’s articles are still found by their writer')

  const pens = async (user: Asker) =>
    payload
      .find({ collection: 'profiles', user, overrideAccess: false, where: { owner: { equals: writer.id } }, depth: 0 })
      .then(({ docs }) => docs.map((doc) => doc.id))
      .catch((): number[] => [])
  check(!(await pens(guest)).includes(pen.id) && !(await pens(marlo)).includes(pen.id), 'nobody else finds a pen name by its owner')
  check((await pens(writer)).includes(pen.id) && (await pens(printer)).includes(pen.id), 'its owner and the paper’s printer do')

  // ── Lists, accounts, bylines ───────────────────────────────────────────────
  for (const visibility of ['public', 'members', 'staff'] as const) {
    const list = await payload.create({ collection: 'lists', data: { name: `${visibility} ${stamp}`, slug: `${visibility}-${stamp}`, kind: 'plain', visibility } })
    undo.unshift(() => payload.delete({ collection: 'lists', id: list.id }))
  }
  const lists = async (user: Asker) =>
    (await payload.find({ collection: 'lists', user, overrideAccess: false, where: { name: { like: stamp } }, sort: 'visibility', depth: 0 })).docs.map((doc) => doc.visibility).sort().join()
  check((await lists(null)) === 'public' && (await lists(guest)) === 'public', 'a visitor and a guest: public lists')
  check((await lists(resident)) === 'members,public', 'a resident: the members’ too')
  check((await lists(editor)) === 'members,public,staff', 'an editor: every list')

  const accounts = async (user: Asker) =>
    payload.find({ collection: 'users', user, overrideAccess: false, limit: 0, pagination: false, depth: 0 }).then(({ docs }) => docs.map((doc) => doc.id)).catch(() => [])
  check((await accounts(null)).length === 0 && (await accounts(guest)).join() === String(guest.id), 'a visitor sees no accounts, a guest their own')
  const raised = await payload.update({ collection: 'users', id: guest.id, data: { role: 'admin', minecraftName: 'IPaaat' }, user: guest, overrideAccess: false, depth: 0 })
  check(raised.role === 'guest' && !raised.minecraftName, 'a guest can’t raise themselves, nor take a player’s name')
  // ── The map's raw records ──────────────────────────────────────────────────
  const player = await make('player', 'player')
  for (const collection of ['battles', 'presence-days'] as const) {
    const opens = (user: Asker) => payload.find({ collection, user, overrideAccess: false, limit: 1, depth: 0, sort: '-createdAt', where: { id: { exists: true } } }).then(() => true).catch(() => false)
    for (const [who, user] of [['a visitor', null], ['a guest', guest], ['a player', player], ['a resident', resident], ['an editor', editor]] as const) check(!(await opens(user)), `${collection}: ${who} doesn’t read them`)
    check(await opens(admin), `${collection}: an admin does`)
  }
  check((await lists(player)) === 'public', 'a player of no town of Azania’s: public lists')
  const unlocks = (user: Asker) =>
    payload.unlock({ collection: 'users', data: { username: writer.username! } as never, overrideAccess: false, req: { user } as never }).then(() => true).catch(() => false)
  check(!(await unlocks(guest)) && !(await unlocks(null)), 'a guest can’t lift the lock on an account')
  const signs = (user: NonNullable<Asker>) =>
    payload
      .create({ collection: 'profiles', data: { name: 'X', title: 'Y', contexts: [rebels.id] }, user, overrideAccess: false, depth: 0 })
      .then((doc) => (undo.unshift(() => payload.delete({ collection: 'profiles', id: doc.id })), true))
      .catch(() => false)
  check(!(await signs(guest)) && (await signs(writer)), 'only someone who writes somewhere makes a byline')
} finally {
  for (const step of undo) await step().catch((error: unknown) => console.error('Left behind:', error))
}
process.exit(failed ? 1 : 0)
