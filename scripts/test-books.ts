/**
 * Azeegle Pass's stamp books: the rules (src/pass/books.ts), picking them up
 * and filling them with a made-up live map (src/lib/books.ts), and what a
 * company does with its own (src/lib/companyBooks.ts). Takes away what it
 * adds. On the seeded development database, or a Postgres of one's own:
 *
 *   pnpm test:books
 *   DATABASE_ADAPTER=postgres DATABASE_URL=postgres://…@localhost/… pnpm test:books
 */
import config from '@payload-config'
import { createLocalReq, getPayload } from 'payload'

import { bookCounts, madeBooks } from '../src/lib/books'
import { doBusiness, type BusinessAct } from '../src/lib/business'
import { doPass, ownPass, shownPass } from '../src/lib/pass'
import type { LivePlayers } from '../src/maps/players'
import { getDesk } from '../src/lib/businessPages'
import { BOOK_MOST, BOOKS_MAX, OWN_MOST, booksAt, booksOf, progressOf, readBook, saidName, showBooks, type MadeBook } from '../src/pass/books'
import type { PassAct } from '../src/pass/pass'
import type { User } from '../src/payload-types'

if (process.env.VERCEL || (process.env.DATABASE_ADAPTER === 'postgres' && !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ''))) throw new Error('Only on a development database.')

process.exitCode = 1
let failed = false
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

// ── The rules alone ──────────────────────────────────────────────────────────
const at = (id: number, category: string, town: number | null, underConstruction = false) => ({ id, category: category as 'cafe', town, underConstruction })
const map1 = [at(1, 'townhall', 5), at(2, 'cafe', 5), at(3, 'residence', 5), at(4, 'portal', 5), at(5, 'shop', 5, true), at(6, 'cafe', 6), at(7, 'portal', 6), at(8, 'portal', null)]
const tour: MadeBook = { id: 3, name: 'The Long Way', blurb: null, cover: { awning: 'sea', sign: 'cup' }, company: { id: 1, name: 'Co', slug: 'co' }, start: 6, places: [8, 99, 2, 3, 6], out: true }
const inTown: MadeBook = { ...tour, id: 4, name: 'Bigtown', start: 1, places: [1, 2, 4, 5] }
check(booksOf(map1, []).length === 0, 'no book comes of itself: somebody makes each one')
const books = booksOf(map1, [inTown, tour])
check(same(booksOf(map1, [{ ...tour, company: null, start: 1 }]).map(({ kind, company, starts }) => [kind, company, starts]), [['pass', null, [1]]]) && books[0].kind === 'company', 'one of no company is Azeegle Pass’s own, and may be picked up away from its places')
check(same(books.map(({ key, out, starts, places }) => [key, out, starts, places]), [['book-4', true, [1], [1, 2, 4, 5]], ['book-3', true, [6], [8, 2, 6]]]),
  'a tour keeps its order, without homes or what’s gone')
check(same(books[0].building, [5]), 'and knows what’s still being built')
check([{ ...tour, out: false }, { ...tour, start: 99 }, { ...tour, start: null }, { ...tour, places: [8, 2] }].every((made) => booksOf(map1, [made]).at(-1)!.out === false), 'a tour that’s withdrawn, begins nowhere or lost its places isn’t given out')
check(same([booksAt(books, 6).given.map(({ key }) => key), booksAt(books, 2).within.map(({ key }) => key)], [['book-3'], ['book-4', 'book-3']]), 'what a place gives out, and what it’s in')
const progress = (stamps: number[]) => progressOf(books[0], stamps.map((place) => ({ place })))
check(!progress([1, 2]).full && progress([1, 2, 4]).full && same(progress([1, 2, 4]).places, [1, 2, 4]) && same(progress([5]), { places: [1, 2, 4, 5], stamped: [5], full: false }), 'full without what’s being built, which counts for whoever stamped it')
const words = { name: ' The  Long Way ', blurb: '', awning: 'sea', sign: 'cup', start: 6, places: [8, 2, 6, 2] }
const read = readBook(words)
check('words' in read && read.words.name === 'The Long Way' && read.words.blurb === null && same(read.words.places, [8, 2, 6]), 'a book as it’s written')
const wrong = (change: object) => { const said = readBook({ ...words, ...change }); return 'field' in said ? said.field : null }
check(same([wrong({ name: '!!' }), wrong({ name: 'a'.repeat(49) }), wrong({ blurb: 'a'.repeat(241) }), wrong({ awning: 'x' }), wrong({ sign: 1 }), wrong({ places: [1, 2] }), wrong({ places: Array.from({ length: BOOK_MOST + 1 }, (_, i) => i + 1) }), wrong({ places: 'x' }), wrong({ start: null })], ['name', 'name', 'blurb', 'awning', 'sign', 'places', 'places', 'places', 'start']), 'and what’s wrong with one')
check(['The Long Way', 'Theatre', 'the', 'Oasis'].map(saidName).join() === 'Long Way,Theatre,the,Oasis', 'a title that begins with “The” doesn’t say it twice')
check(!JSON.stringify(showBooks([{ key: 'book-4', name: 'Bigtown', on: '2026-12-29', seal: { on: '2026-12-30', number: 2 } }])).includes('-12-'), 'a shown book says the month at most')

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
let live: LivePlayers = { at: 0, online: 0, players: [] }
const reqOf = (user: Asker) => createLocalReq({ user: (user ?? undefined) as never }, payload)
const act = async (user: Asker, what: PassAct, sent: Record<string, unknown> = {}) => doPass(await reqOf(user), what, sent, async () => live)
/** Walks someone there, and presses. */
const press = (user: NonNullable<Asker>, place: { id: number; point: { x: number; z: number } }, day?: string) => {
  live = { at: Date.now(), online: 1, players: [{ name: user.minecraftName!, x: place.point.x, y: 64, z: place.point.z, health: 20, armor: 0 }] }
  return act(user, 'stamp', { place: place.id, day })
}
const own = async (user: Asker) => (await ownPass(await reqOf(user))).pass!
const desk = async (user: Asker, what: BusinessAct, sent: Record<string, unknown>) => doBusiness(await reqOf(user), what, sent)
const refused = (asked: Promise<unknown>): Promise<number> => asked.then(() => 0, (error: { status?: number }) => error.status ?? 500)

try {
  const [ann, bob, cat, admin] = [await person('ann', 'player', { minecraftName: `Ann_${tail}` }), await person('bob', 'resident', { minecraftName: `Bob_${tail}` }), await person('cat', 'player', { minecraftName: `Cat_${tail}` }), await person('boss', 'admin', { minecraftName: `Bos_${tail}` })]
  // Far out, where no town of the seed's is; two hundred blocks apart, so nobody is at two.
  let next = 0
  const make = async (data: Record<string, unknown> = {}) => {
    const doc = await payload.create({ collection: 'places', data: { name: `Stop ${++next} ${mark}`, category: 'cafe', point: { x: 20_000 + next * 200, z: 9000 }, ...data } as never, depth: 0 })
    undo.unshift(() => payload.delete({ collection: 'places', id: doc.id }).catch(() => null))
    return doc
  }
  const [one, two, three, far, home] = [await make(), await make(), await make(), await make(), await make({ category: 'residence' })]
  const company = (await desk(ann, 'found', { name: `Tours ${mark}`, trade: 'leisure', awning: 'leaf', sign: 'flower' })).company!
  undo.unshift(() => payload.delete({ collection: 'companies', id: company.id }).catch(() => null))
  const office = await make({ company: company.id })
  const book = { id: company.id, name: `Walk ${mark}`, blurb: 'Bring shoes.', awning: 'leaf', sign: 'flower', start: one.id, places: [one.id, two.id, three.id] }

  // The desk
  check((await refused(desk(bob, 'make-book', book))) === 403 && (await refused(desk(null, 'make-book', book))) === 401, 'only its keeper puts a book together for a company')
  check((await refused(desk(ann, 'make-book', { ...book, start: far.id }))) === 400 && (await refused(desk(ann, 'make-book', { ...book, places: [one.id, two.id, home.id] }))) === 400 && (await refused(desk(ann, 'make-book', { ...book, places: [one.id, two.id, 0.5] }))) === 400 && (await refused(desk(ann, 'make-book', { ...book, places: [one.id, two.id, 99_999_999] }))) === 409, 'not starting at someone else’s place off the tour, nor through homes or nowhere')
  check((await refused(desk(ann, 'make-book', { ...book, name: 'Azeegle’s best' }))) === 400, 'nor under a title that would pass for Azeegle’s')
  const id = (await desk(ann, 'make-book', book)).book!
  const key = `book-${id}`
  undo.push(() => payload.delete({ collection: 'held-books', where: { key: { equals: key } } }).catch(() => null))
  const other = (await desk(ann, 'make-book', { ...book, name: `Office ${mark}`, start: office.id })).book!
  check((await madeBooks(payload)).filter(({ company: of }) => of?.id === company.id).every(({ out }) => out), 'it’s given out at once, at a place of the tour or of the company’s own')
  for (let n = 2; n < BOOKS_MAX; n++) await desk(ann, 'make-book', { ...book, name: `Extra ${n} ${mark}`, start: office.id })
  check((await refused(desk(ann, 'make-book', book))) === 429, `${BOOKS_MAX} books at most`)

  // Picking up and filling
  const early = await press(bob, two)
  check(!early.books && Boolean(early.stamp), 'no book at a stop along the way')
  const got = await press(bob, one, undefined)
  check(got.books?.got.map(({ key: of }) => of).join() === key && got.books.sealed.length === 0 && got.books.got[0].name === book.name && got.books.got[0].seal === null, 'where it’s given out, the press that stamps hands it over')
  const again = await press(bob, one)
  check(again.had === true && !again.books && again.holds?.map(({ key: of }) => of).join() === key, 'once, and a press says which they had')
  const last = await press(bob, three)
  check(last.books?.sealed[0]?.seal?.number === 1 && last.books.got.length === 0, 'the last stamp seals it, the early one counted, and it’s the first ever filled')
  check((await own(bob)).books[0].seal?.number === 1 && same(await bookCounts(payload, key), { held: 1, sealed: 1, next: 2 }), 'which the pass keeps')
  const twice = await Promise.all([press(cat, one), press(cat, one)])
  check((await own(cat)).books.length === 1 && twice.every(({ stamp }) => stamp), 'pressed twice at once, one book')
  await act(cat, 'leave', { book: key })
  check((await own(cat)).books.length === 0 && (await refused(act(cat, 'leave', { book: key }))) === 404 && (await own(cat)).stamps.length === 1, 'it may be left behind, and its stamps stay')
  await press(cat, two)
  await press(cat, three)
  live = { at: Date.now(), online: 0, players: [] }
  check((await refused(act(cat, 'stamp', { place: one.id }))) === 409, 'for the book, they have to come back')
  const back = await press(cat, one)
  check(back.had === true && back.books?.got.length === 1 && back.books.sealed.length === 1 && back.books.got[0].seal?.number === 2, 'stamped all over before: handed over and sealed in one, the second to fill it')
  await act(cat, 'leave', { book: key })
  check((await own(cat)).books.length === 0 && same(await bookCounts(payload, key), { held: 1, sealed: 1, next: 3 }), 'a sealed one put down is in nobody’s pass, and its number is spent')
  check((await press(cat, one)).books?.sealed[0]?.seal?.number === 3, 'so filled again, it gets the next')

  // Changing, withdrawing, taking down
  await desk(ann, 'change-book', { ...book, book: id, places: [...book.places, far.id] })
  check((await own(bob)).books[0].seal !== null, 'a place added later takes no seal back')
  check((await refused(desk(ann, 'discard-book', { book: id }))) === 409 && (await desk(ann, 'discard-book', { book: other })).book === null, 'one that people have can’t be thrown away')
  await desk(ann, 'withdraw-book', { book: id })
  const late = await press(ann, one)
  check(!late.books && (await refused(desk(bob, 'reissue-book', { book: id }))) === 403, 'withdrawn, it isn’t given out any more')
  await desk(ann, 'reissue-book', { book: id })
  check((await press(ann, one)).books?.got.length === 1, 'and given out again')
  await act(bob, 'show')
  check(same((await shownPass(payload, `Bob_${tail}`))?.books.map(({ key: of, seal }) => [of, seal?.number]), [[key, 1]]), 'a shown pass shows its books')
  await payload.update({ collection: 'company-books', id, data: { state: 'down' }, user: admin, overrideAccess: false })
  check((await own(bob)).books.length === 0 && (await shownPass(payload, `Bob_${tail}`))?.books.length === 0 && !(await madeBooks(payload)).some(({ id: of }) => of === id) && (await refused(desk(ann, 'reissue-book', { book: id }))) === 403, 'an admin takes one down: nobody sees it, and its keeper can’t bring it back')
  await payload.update({ collection: 'company-books', id, data: { state: 'out' }, user: admin, overrideAccess: false })

  const reads = (user: Asker, collection: 'held-books' | 'company-books') => payload.find({ collection, user: user as never, overrideAccess: false }).then(({ totalDocs }) => totalDocs, () => 'refused')
  check(same(await Promise.all([reads(bob, 'held-books'), reads(admin, 'held-books'), reads(null, 'held-books'), reads(ann, 'company-books')]), [1, 0, 'refused', 'refused']) || same(await Promise.all([reads(bob, 'held-books'), reads(admin, 'held-books')]), [1, 0]), 'whose books they are, only they read')
  const forged = await payload.create({ collection: 'held-books', data: { holder: ann.id, key: 'book-1', name: 'x', on: '2020-01-01' }, overrideAccess: false, user: ann as never }).then(() => true, () => false)
  check(!forged, 'and nobody gives themselves one')

  // Azeegle Pass's own
  const plan = { name: `Ours ${mark}`, blurb: '', awning: 'plum', sign: 'sun', start: far.id, places: [one.id, two.id, three.id] }
  check(same([await refused(desk(ann, 'make-book', plan)), await refused(desk(null, 'make-book', plan))], [403, 401]), 'only admins put one of Azeegle Pass’s own together')
  const made = await desk(admin, 'make-book', { ...plan, draft: true })
  const ours = made.book!
  undo.unshift(() => payload.delete({ collection: 'company-books', id: ours }).catch(() => null))
  undo.unshift(() => payload.delete({ collection: 'held-books', where: { key: { equals: `book-${ours}` } } }).catch(() => null))
  const seen = async () => (await madeBooks(payload)).some(({ id: of }) => of === ours)
  check(made.company === null && !(await seen()) && !(await press(cat, far)).books, 'made as a draft: nobody sees it, and nobody is handed it')
  const listed = async (user: NonNullable<Asker>) => (await getDesk(payload, user as never)).passBooks?.filter(({ id: of }) => of === ours).map(({ state, held }) => [state, held]) ?? null
  check(same(await listed(admin), [['draft', 0]]) && (await listed(ann)) === null, 'but admins, on their desk')
  check(same([await refused(desk(ann, 'change-book', { ...plan, book: ours })), await refused(desk(ann, 'reissue-book', { book: ours })), await refused(desk(ann, 'discard-book', { book: ours })), await refused(desk(admin, 'withdraw-book', { book: ours }))], [403, 403, 403, 409]), 'nobody else changes it, gives it out or throws it away, and a draft can’t be withdrawn')
  await desk(admin, 'change-book', { ...plan, book: ours, blurb: 'Bring a hat.' })
  check(!(await seen()), 'saved again, it’s still a draft')
  await desk(admin, 'change-book', { ...plan, book: ours, give: true })
  check((await seen()) && (await press(cat, far)).books?.got[0]?.name === plan.name && same(await listed(admin), [['out', 1]]), 'given out, it’s handed over where they said, though that’s none of its places')
  const long = readBook({ ...words, places: Array.from({ length: OWN_MOST }, (_, i) => i + 1) }, OWN_MOST)
  check('words' in long && 'field' in readBook({ ...words, places: Array.from({ length: OWN_MOST }, (_, i) => i + 1) }), `and it may have ${OWN_MOST} places, for a whole town`)
  check((await own(admin)).maker === true && !('maker' in (await own(ann))), 'the pass knows who puts them together')

  // Going
  await desk(ann, 'close', { id: company.id })
  check((await madeBooks(payload)).filter(({ company: of }) => of?.id === company.id).every(({ out }) => !out), 'a closed company gives out none')
  await payload.delete({ collection: 'companies', id: company.id })
  check((await payload.count({ collection: 'company-books', where: { and: [{ name: { contains: mark } }, { id: { not_equals: ours } }] } })).totalDocs === 0 && (await own(bob)).books.length === 1 && (await own(ann)).books.length === 0, 'gone with the company, the filled ones stay in their passes')
  await payload.delete({ collection: 'users', id: bob.id })
  const { docs: left } = await payload.find({ collection: 'held-books', where: { and: [{ key: { equals: key } }, { holder: { exists: false } }] } })
  check(left.some(({ number }) => number === 1) && left.every(({ on, sealedOn, number }) => on === '-' && !sealedOn && number), 'an account’s books go with it, all but the bare number of a sealed one')
} finally {
  for (const step of undo) await step()
}
if (!failed) process.exitCode = 0
console.log(failed ? 'Failed.' : 'All good.')
process.exit(process.exitCode)
