/**
 * Azeegle Business: the rules (src/business/rules.ts), what players may do
 * (src/lib/business.ts) and what each kind of account may read or write over
 * Payload's own API. Takes away what it adds. In SQLite on the seeded
 * development database, or, for two at once, on a Postgres of one's own:
 *
 *   pnpm test:business
 *   DATABASE_ADAPTER=postgres DATABASE_URL=postgres://…@localhost/… pnpm test:business
 */
import config from '@payload-config'
import { createLocalReq, getPayload, type Where } from 'payload'

import { FOUNDED_MAX, isReserved, nameKey, prose, readShare, readWares, readWords, slugOf, wouldCircle } from '../src/business/rules'
import { doBusiness, type BusinessAct, type Sent } from '../src/lib/business'
import { getDesk } from '../src/lib/businessPages'
import type { User } from '../src/payload-types'

const postgres = process.env.DATABASE_ADAPTER === 'postgres'
if (process.env.VERCEL || (postgres && !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ''))) throw new Error('Only on a development database.')

process.exitCode = 1
let failed = false
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

// ── The rules alone ──────────────────────────────────────────────────────────
const good = { name: ' Sun  Well\u200b Bakery ', motto: 'Bread', about: 'a\r\n\r\n\r\nb', trade: 'food', awning: 'sea', sign: 'bread', town: 'Los Oasis' }
const read = readWords(good)
check('words' in read && read.words.name === 'Sun Well Bakery' && read.words.about === 'a\n\nb' && read.words.town === 'Los_Oasis', 'words are tidied')
check('field' in readWords({ ...good, name: 'ab' }) && 'field' in readWords({ ...good, name: '!!!!' }) && 'field' in readWords({ ...good, trade: 'constructor' }), 'and refused when they’re none')
check(nameKey('Sun-Well Bakery') === nameKey('sunwell bakery') && slugOf('Desk') === 'desk-company' && slugOf('Käse & Co.') === 'ka-se-co', 'names and addresses')
check(['Azeegle Maps', 'A Z E E G L E', 'Azéegle', 'The Azanian  Times', 'Azania', 'Government Bakery'].every(isReserved) && !['Azanian Bakery', 'Sunwell', 'Times New Bread'].some(isReserved), 'names that would pass for Azeegle’s or the Government’s')
check(prose('a\u0000b\tc') === 'ab c', 'running text loses what can’t be seen')
check(readShare('40') === 40 && readShare('') === null && readShare(0) === undefined && readShare(33.3) === undefined && readShare(101) === undefined, 'shares are whole per cent')
check(wouldCircle(1, 3, new Map([[3, [2]], [2, [1]]])) && !wouldCircle(3, 1, new Map([[3, [2]], [2, [1]]])) && !wouldCircle(9, 1, new Map([[1, [2]], [2, [1]]])), 'circles are found, and don’t hang')
check(JSON.stringify(readWares([{ item: ' Bread ', chest: true, price: '$4' }, { item: 'Moonlight', chest: 'yes' }, { item: '' }])) === '[{"item":"Bread","chest":true},{"item":"Moonlight","chest":false}]' && readWares([{ item: 'a'.repeat(41) }]) === null && readWares('x') === null && readWares(Array(25).fill({ item: 'a' })) === null, 'wares')

// ── As players ───────────────────────────────────────────────────────────────
const payload = await getPayload({ config })
const stamp = Date.now().toString(36)
const accounts: number[] = []
const person = async (name: string, role: User['role'], minecraftName?: string, extra: Partial<User> = {}) => {
  const doc = await payload.create({
    collection: 'users',
    data: { username: `${name}-${stamp}`, password: `test-${stamp}-password`, name, role, minecraftName, ...extra } as never,
    depth: 0,
  })
  accounts.push(doc.id)
  return { ...doc, collection: 'users' as const } as User & { collection: 'users' }
}
type Asker = (User & { collection: 'users' }) | null
const act = async (user: Asker, what: BusinessAct, sent: Sent = {}) => {
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  return doBusiness(req, what, sent)
}
const refused = async (user: Asker, what: BusinessAct, sent: Sent = {}): Promise<number> =>
  act(user, what, sent).then(() => 0, (error: { status?: number }) => error.status ?? 500)
const words = (name: string) => ({ name: `${name} ${stamp}`, trade: 'food', awning: 'sea', sign: 'bread' })
const tail = stamp.slice(-5)

try {
  const [ann, bob, cat, dan, nameless, barred, editor, admin] = await Promise.all([
    person('ann', 'player', `Ann_${tail}`),
    person('bob', 'guest', `Bob_${tail}`),
    person('cat', 'resident', `Cat_${tail}`),
    person('dan', 'player', `Dan_${tail}`),
    person('nameless', 'resident'),
    person('barred', 'player', `Bar_${tail}`, { mapBarred: true }),
    person('editor', 'editor', `Edi_${tail}`),
    person('boss', 'admin'),
  ])

  check((await refused(null, 'found', words('A'))) === 401, 'a visitor founds nothing')
  check((await refused(nameless, 'found', words('A'))) === 403 && (await refused(barred, 'found', words('A'))) === 403, 'nor does an account without a player, or one kept from the map')
  const bakery = (await act(ann, 'found', words('Bakery'))).company!
  check(bakery.state === 'registered', 'a player from anywhere founds one, and it’s registered there and then')
  const [founding] = (await payload.find({ collection: 'company-ties', where: { company: { equals: bakery.id } }, depth: 0 })).docs
  check(founding?.kind === 'owner' && founding.player === `Ann_${tail}` && founding.agreed === true, 'and it’s theirs, for everyone to see')
  check((await refused(bob, 'found', { ...words('x'), name: `Azeegle ${stamp}` })) === 400 && (await refused(ann, 'edit', { ...words('x'), name: `Azeegle ${stamp}`, id: bakery.id })) === 400, 'nobody passes for Azeegle')
  check((await refused(bob, 'found', { ...words('Bakery'), name: `BAKERY-${stamp}` })) === 409, 'a name is taken however it’s written')
  check((await refused(bob, 'edit', { ...words('Mine now'), id: bakery.id })) === 403 && (await refused(bob, 'discard', { id: bakery.id })) === 403, 'and nobody else’s to change')
  const renamed = (await act(ann, 'edit', { ...words('Bakehouse'), about: 'Bread.', id: bakery.id })).company!
  check(renamed.slug === `bakehouse-${stamp}`, 'on its first day it may be renamed, and its address follows')
  await act(ann, 'edit', { ...words('Bakery'), id: bakery.id })
  const slip = (await act(ann, 'found', words('Slip'))).company!
  await act(ann, 'discard', { id: slip.id })
  check(!(await payload.findByID({ collection: 'companies', id: slip.id, disableErrors: true })), 'or taken out of the register again')
  const yesterday = new Date(Date.now() - 86_400_000 - 60_000).toISOString()
  await payload.update({ collection: 'companies', id: bakery.id, data: { registeredAt: yesterday } })
  check((await refused(ann, 'edit', { ...words('Other name'), id: bakery.id })) === 403, 'after that it keeps its name')
  check((await refused(ann, 'discard', { id: bakery.id })) === 409, 'and its place in the register')
  check((await act(admin, 'edit', { ...words('Bakery'), about: 'Bread.', id: bakery.id })).company!.slug === `bakery-${stamp}`, 'an admin may still change it, and its address stays')
  check((await refused(bob, 'edit', { ...words('Bakery'), id: bakery.id })) === 403, 'and is changed by its keeper alone')

  // Being named
  const theirs: [BusinessAct, Sent][] = [
    ['edit', { ...words('Bakery'), about: 'Mine.' }], ['close', {}], ['strike', { reason: 'Test' }], ['restore', {}],
    ['offer', { player: `Bob_${tail}` }], ['name', { kind: 'owner', player: `Edi_${tail}` }],
  ]
  const editors = await Promise.all(theirs.map(([what, sent]) => refused(editor, what, { ...sent, id: bakery.id })))
  check(editors.every((status) => status === 403), 'an editor changes, closes, strikes and hands on nobody else’s')
  check((await refused(editor, 'change', { tie: founding.id, share: 1 })) === 404 && (await refused(editor, 'drop', { tie: founding.id })) === 404, '… nor who’s named on it')
  check((await refused(editor, 'found', { ...words('x'), name: `Azeegle ${stamp}` })) === 400, '… nor passes for Azeegle')
  const press = (await act(editor, 'found', words('Editors'))).company!
  check((await act(editor, 'edit', { ...words('Editors'), about: 'Ink.', id: press.id })).company!.id === press.id, 'but keeps one of their own like anyone')
  const [desk, all] = await Promise.all([getDesk(payload, editor), getDesk(payload, admin)])
  check(!desk.admin && desk.ledger.length === 0 && desk.companies.length === 1 && all.ledger.some(({ id }) => id === bakery.id), 'their desk shows their own alone; an admin’s the whole register')

  const named = (await act(ann, 'name', { id: bakery.id, kind: 'staff', player: `bob_${tail}`, role: 'Baker' })).tie!
  check(!named.agreed, 'someone named is asked first')
  check((await refused(cat, 'agree', { tie: named.id, role: 'Baker' })) === 404 && (await refused(ann, 'agree', { tie: named.id, role: 'Baker' })) === 403, 'nobody agrees for them')
  check((await refused(bob, 'agree', { tie: named.id, role: 'Chief' })) === 409, 'nor to something they weren’t shown')
  await act(bob, 'agree', { tie: named.id, share: null, role: 'Baker' })
  check((await act(ann, 'change', { tie: named.id, role: 'Baker' })).tie!.agreed, 'saving it unchanged asks nobody')
  check(!(await act(ann, 'change', { tie: named.id, role: 'Fool' })).tie!.agreed, 'a new role asks them again')
  await act(bob, 'drop', { tie: named.id })
  check(true, 'they may leave')

  // Shares and circles
  const founder = (await payload.find({ collection: 'company-ties', where: { company: { equals: bakery.id } }, depth: 0 })).docs[0]
  check((await refused(ann, 'drop', { tie: founder.id })) === 409, 'its last owner isn’t taken off')
  await act(ann, 'change', { tie: founder.id, share: 70, role: 'Founder' })
  check((await refused(ann, 'name', { id: bakery.id, kind: 'owner', player: `Cat_${tail}`, share: 31 })) === 400, 'no more than the whole is shared out')
  const group = (await act(bob, 'found', words('Group'))).company!
  await act(admin, 'strike', { id: group.id, reason: 'Test' })
  check((await refused(ann, 'name', { id: bakery.id, kind: 'owner', holder: group.id })) === 404, 'a company that’s struck is nowhere to others')
  check((await refused(bob, 'restore', { id: group.id })) === 403, 'and only an admin puts it back')
  await act(admin, 'restore', { id: group.id })
  const held = (await act(ann, 'name', { id: bakery.id, kind: 'owner', holder: group.id, share: 30 })).tie!
  check(!held.agreed && (await refused(ann, 'agree', { tie: held.id, share: 30 })) === 403, 'a company named as owner is asked, too')
  await act(bob, 'agree', { tie: held.id, share: 30, role: null })
  check((await refused(bob, 'name', { id: group.id, kind: 'owner', holder: bakery.id })) === 400 && (await refused(bob, 'name', { id: group.id, kind: 'owner', holder: group.id })) === 400, 'none comes to own itself')

  // On the map
  const place = await payload.create({ collection: 'places', data: { name: `Stall ${stamp}`, category: 'shop', point: { x: 3424, z: 5096 }, createdBy: cat.id } as never, depth: 0 })
  try {
    const link = (user: Asker, company: number | null) =>
      payload.update({ collection: 'places', id: place.id, data: { company }, user, overrideAccess: false, depth: 0 }).then(({ company: now }) => now ?? null, () => 'refused')
    const stock = (wares: unknown) =>
      payload.update({ collection: 'places', id: place.id, data: { wares } as never, depth: 0 }).then(({ wares: now }) => JSON.stringify(now), () => 'refused')
    const kept = await stock([{ item: ' Bread ', chest: true, price: '$4' }, { item: 'Sunrise buns' }])
    check(kept === '[{"item":"Bread","chest":true},{"item":"Sunrise buns","chest":false}]', 'what it sells is kept, without a price')
    const still = async () => JSON.stringify((await payload.findByID({ collection: 'places', id: place.id, depth: 0 })).wares)
    check((await stock([{ item: 'a'.repeat(41) }])) === 'refused' && (await still()) === kept, 'a list that isn’t right is refused, and the one before stays')
    const mapper = { ...ann, cartography: 'world' as const }
    check((await link({ ...cat, cartography: 'world' }, bakery.id)) === 'refused', 'nobody puts another’s company on a place')
    check((await link(editor, bakery.id)) === 'refused', 'an editor neither')
    check((await link(mapper, bakery.id)) === bakery.id, 'its keeper does, where they may draw')
    check((await refused(cat, 'unlink', { place: place.id })) === 403, 'only its keeper takes it off from the desk')
    await act(ann, 'unlink', { place: place.id })
    check(!(await payload.findByID({ collection: 'places', id: place.id, depth: 0 })).company, 'and it’s off')
    await payload.update({ collection: 'places', id: place.id, data: { company: bakery.id, companyOwns: true } })
    await act(ann, 'unlink', { place: place.id })
    check(!(await payload.findByID({ collection: 'places', id: place.id, depth: 0 })).companyOwns, 'also off one the town says it owns')
    await link(mapper, bakery.id)
  } finally {
    await payload.delete({ collection: 'places', id: place.id })
  }

  // Handing over
  await act(ann, 'offer', { id: bakery.id, player: `Cat_${tail}` })
  check((await refused(bob, 'take', { id: bakery.id })) === 409, 'only whom it’s offered to takes it')
  await act(cat, 'take', { id: bakery.id })
  check((await refused(ann, 'close', { id: bakery.id })) === 403, 'whoever handed it on keeps it no more')

  const parent = (await act(bob, 'found', words('Parent'))).company!
  const child = (await act(bob, 'found', words('Child'))).company!
  await act(bob, 'name', { id: child.id, kind: 'owner', holder: parent.id })
  check((await refused(bob, 'discard', { id: parent.id })) === 409, 'one that owns another isn’t taken out from under it')
  await act(bob, 'discard', { id: child.id })
  await act(bob, 'discard', { id: parent.id })

  // ── Over Payload's own API ─────────────────────────────────────────────────
  const struck = (await act(ann, 'found', words('Struck'))).company!
  check((await refused(ann, 'strike', { id: struck.id, reason: 'Test' })) === 403 && (await refused(admin, 'strike', { id: struck.id })) === 400, 'striking is for admins, and needs its reason')
  await act(admin, 'strike', { id: struck.id, reason: 'Test' })
  const asked = (await act(cat, 'name', { id: bakery.id, kind: 'staff', player: `Ann_${tail}`, role: 'Secret' })).tie!
  const seen = (collection: 'companies' | 'company-ties', user: Asker, where: Where) =>
    payload.find({ collection, where, user, overrideAccess: false, depth: 1 }).then(({ docs }) => docs as unknown as Record<string, unknown>[], () => [])
  for (const [who, user] of [['a visitor', null], ['a guest', bob], ['a player', ann], ['a resident', cat], ['an editor', editor]] as const) {
    check((await seen('companies', user, { id: { equals: struck.id } })).length === 0, `${who} doesn’t read what was struck`)
    const [open] = await seen('companies', user, { id: { equals: bakery.id } })
    check(Boolean(open) && !('keeper' in open) && !('reason' in open) && !('offeredTo' in open), '… nor which account keeps what is')
    check((await seen('companies', user, { keeper: { equals: cat.id } })).length === 0, '… nor finds it by the account')
    check((await seen('company-ties', user, { id: { equals: asked.id } })).length === 0, '… nor who’s been asked')
    const writes = await Promise.allSettled([
      payload.update({ collection: 'companies', id: bakery.id, data: { name: 'x' }, user, overrideAccess: false }),
      payload.create({ collection: 'companies', data: { ...words('Sneak'), state: 'registered' } as never, user, overrideAccess: false }),
      payload.delete({ collection: 'companies', id: bakery.id, user, overrideAccess: false }),
      payload.update({ collection: 'company-ties', id: asked.id, data: { agreed: true }, user, overrideAccess: false }),
    ])
    check(writes.every(({ status }) => status === 'rejected'), '… nor writes there')
  }
  check((await seen('companies', admin, { id: { equals: struck.id } })).length === 1, 'an admin reads it')
  await act(admin, 'strike', { id: bakery.id, reason: 'Test' })
  check((await refused(cat, 'edit', { ...words('Bakery'), id: bakery.id })) === 403 && (await seen('companies', null, { id: { equals: bakery.id } })).length === 0, 'one struck is gone, for its keeper too')

  // ── Two at once ────────────────────────────────────────────────────────────
  if (postgres) {
    const twin = (await act(cat, 'found', words('Twin'))).company!
    const many = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => act(cat, 'name', { id: twin.id, kind: 'owner', player: `P${i}_${tail}`, share: 40 })))
    check(many.filter(({ status }) => status === 'fulfilled').length === 2, 'six at once share out 40% each: two get it')
    const other = (await act(cat, 'found', words('Other'))).company!
    const both = await Promise.allSettled([
      act(cat, 'name', { id: twin.id, kind: 'owner', holder: other.id }),
      act(cat, 'name', { id: other.id, kind: 'owner', holder: twin.id }),
    ])
    check(both.filter(({ status }) => status === 'fulfilled').length === 1, 'two at once can’t close a circle')
    const same = await Promise.allSettled(Array.from({ length: 4 }, () => act(bob, 'found', words('Same'))))
    check(same.filter(({ status }) => status === 'fulfilled').length === 1, 'four at once found one company of a name')
    const lots = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => act(admin, 'found', words(`Lot ${i}`))))
    check(lots.every(({ status }) => status === 'fulfilled'), 'an admin founds as many as they like')
    const crowd = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => act(dan, 'found', words(`Crowd ${i}`))))
    check(crowd.filter(({ status }) => status === 'fulfilled').length === FOUNDED_MAX, 'and nobody else gets past the day’s limit')
  }
} finally {
  await payload.delete({ collection: 'companies', where: { name: { contains: stamp } } })
  if (accounts.length) await payload.delete({ collection: 'users', where: { id: { in: accounts } } })
}

console.log(failed ? '\nSomething failed.' : '\nAll good.')
if (!failed) process.exitCode = 0
process.exit()
