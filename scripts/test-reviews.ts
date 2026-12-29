/**
 * Reviews of places: the rules (src/maps/reviews.ts), checking in from the
 * stamp's press on, writing and answering (src/lib/reviews.ts, src/lib/pass.ts)
 * with a made-up live map, and what each kind of account
 * may read over Payload's own API. Takes away what it adds. On the seeded
 * development database, or a Postgres of one's own:
 *
 *   pnpm test:reviews
 *   DATABASE_ADAPTER=postgres DATABASE_URL=postgres://…@localhost/… pnpm test:reviews
 */
import config from '@payload-config'
import { createLocalReq, getPayload } from 'payload'

import { doPass } from '../src/lib/pass'
import { doReview, reviewsBy, reviewsOf } from '../src/lib/reviews'
import type { LivePlayers } from '../src/maps/players'
import { isAt, isOwnPlace, isReviewable, mayReply, readReply, readReview, showReviews, STAY_LONGEST_MS, VISIT_MS, type ReviewAct } from '../src/maps/reviews'
import type { User } from '../src/payload-types'

if (process.env.VERCEL || (process.env.DATABASE_ADAPTER === 'postgres' && !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ''))) throw new Error('Only on a development database.')

process.exitCode = 1
let failed = false
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

// ── The rules alone ──────────────────────────────────────────────────────────
const square: [number, number][] = [[0, 0], [40, 0], [40, 40], [0, 40]]
check(isAt({ point: [0, 0], outline: null }, [0, 30]) && !isAt({ point: [0, 0], outline: null }, [0, 31]), 'near the pin is there')
check(isAt({ point: [20, 20], outline: square }, [39, 1]) && isAt({ point: [20, 20], outline: square }, [-3, 20]) && !isAt({ point: [20, 20], outline: square }, [-6, 20]), 'within the outline, or at its counter')
check(!isReviewable('residence') && !isReviewable('district') && isReviewable('danger') && isReviewable('bakery'), 'homes aren’t reviewed')
check('review' in readReview({ stars: 1 }) && [0, 6, 2.5, '5', null].every((stars) => 'field' in readReview({ stars })), 'one to five stars')
check('field' in readReview({ stars: 3, words: 'a'.repeat(301) }) && 'field' in readReview({ stars: 3, pen: 'a'.repeat(31) }) && 'field' in readReview({ stars: 3, pen: 'Azeegle Maps' }) && 'field' in readReview({ stars: 3, pen: '!!!' }), 'words and names too long, or not theirs')
const kept = [2, 3, 5].map((stars, id) => ({ id, stars, writtenAt: `2026-1${id}-04T00:00:00.000Z`, words: null, pen: null }))
const three = showReviews(kept, false, 0)
check(three.average === 3.3 && three.reviews[0].month === '2026-12' && three.reviews[0].pen === 'A visitor' && !JSON.stringify(three).includes('-04'), 'the average of three, the newest first, and only the month')
check(showReviews(kept.slice(1), false, 0).average === null, 'no average of two')
check(showReviews(kept, true, 0).reviews.every(({ stars }) => stars === 5) && showReviews([], true, 0).average === 5, 'Azeegle’s own places have five')
check(isOwnPlace({ owner: 'Ann', company: null }, ['ann'], []) && isOwnPlace({ owner: null, company: 4 }, ['Bob'], [4]) && !isOwnPlace({ owner: null, company: 4 }, ['Bob'], []), 'whose place it is')
check(mayReply({ owner: 'Ann', company: null }, ['Ann'], [], false, false) && !mayReply({ owner: 'Ann', company: null }, ['Bob'], [], false, true) && mayReply({ owner: null, company: 1 }, [], [], true, true) && !mayReply({ owner: null, company: 1 }, [], [], true, false), 'who answers: whoever runs it, and an admin for Azeegle')
check('message' in readReply('  ') && 'message' in readReply('a'.repeat(301)) && 'words' in readReply('Thank you!'), 'an answer has words, and not too many')
const signed = showReviews([{ ...kept[0], pen: 'ann_1', player: 'Ann_1' }, { ...kept[1], pen: 'Shopper', player: 'Bob_1' }], false, 0, new Set([0, 1])).reviews
check(JSON.stringify(signed.map(({ pen, by }) => [pen, by])) === '[["Shopper",null],["Ann_1",{"name":"Ann_1","pass":true}]]', 'signed with their own name, it’s that player’s; under a nickname nobody’s')

// ── As players ───────────────────────────────────────────────────────────────
const payload = await getPayload({ config })
const stamp = Date.now().toString(36)
const tail = stamp.slice(-5)
const undo: (() => Promise<unknown>)[] = []
const person = async (name: string, role: User['role'], minecraftName?: string, extra: Partial<User> = {}) => {
  const doc = await payload.create({ collection: 'users', data: { username: `${name}-${stamp}`, password: `test-${stamp}-password`, name, role, minecraftName, ...extra } as never, depth: 0 })
  undo.unshift(() => payload.delete({ collection: 'users', id: doc.id }))
  return { ...doc, collection: 'users' as const }
}
type Asker = Awaited<ReturnType<typeof person>> | null

/** The made-up map: its clock, and who stands where. */
let clock = Date.now()
let map: LivePlayers = { at: clock, online: 0, players: [] }
const stand = (name: string, x: number, z: number, later = 0) => {
  clock += later
  map = { at: clock, online: 1, players: [{ name, x, y: 64, z, health: 20, armor: 0 }] }
}
const act = async (user: Asker, place: number, what: ReviewAct, sent: Record<string, unknown> = {}) =>
  doReview(await createLocalReq({ user: user ?? undefined }, payload), place, what, sent, async () => map)
const refused = (user: Asker, place: number, what: ReviewAct, sent: Record<string, unknown> = {}): Promise<number> =>
  act(user, place, what, sent).then(() => 0, (error: { status?: number }) => error.status ?? 500)
/** "I'm here": the stamp's press, which begins the minute. */
const press = async (user: Asker, place: number) => doPass(await createLocalReq({ user: user ?? undefined }, payload), 'stamp', { place }, async () => map)
const visit = async (user: NonNullable<Asker>, place: number, at: [number, number] = [3424, 5096]) => {
  stand(user.minecraftName!, ...at)
  const { stay } = await press(user, place)
  stand(user.minecraftName!, ...at, 61_000)
  return act(user, place, 'stayed', { token: stay!.token })
}

try {
  const [ann, bob, cat, dan, nameless, barred, editor, admin] = [
    await person('ann', 'player', `Ann_${tail}`), await person('bob', 'guest', `Bob_${tail}`), await person('cat', 'resident', `Cat_${tail}`), await person('dan', 'player', `Dan_${tail}`),
    await person('nameless', 'resident'), await person('barred', 'player', `Bar_${tail}`, { mapBarred: true }), await person('editor', 'editor', `Edi_${tail}`), await person('boss', 'admin', `Bos_${tail}`),
  ]
  const make = async (data: Record<string, unknown>) => {
    const doc = await payload.create({ collection: 'places', data: { name: `Stall ${stamp}`, category: 'shop', point: { x: 3424, z: 5096 }, ...data } as never, depth: 0 })
    undo.unshift(() => payload.delete({ collection: 'places', id: doc.id }).catch(() => null))
    return doc
  }
  const stall = await make({ owner: `Dan_${tail}` })
  const home = await make({ category: 'residence' })
  const companies = await payload.find({ collection: 'companies', where: { slug: { equals: 'azeegle-maps' } }, limit: 1, depth: 0 })
  const shown = (id = stall.id, slug: string | null = null) => reviewsOf(payload, { id, category: 'shop' }, slug)

  stand(`Bar_${tail}`, 3424, 5096)
  check((await refused(null, stall.id, 'mine')) === 401 && (await refused(nameless, stall.id, 'mine')) === 403, 'nobody without a player')
  const kept = await press(barred, stall.id)
  check(Boolean(kept.stamp) && !kept.stay && !kept.mine && (await refused(barred, stall.id, 'stayed', { token: 'x' })) === 403, 'one kept from the map gets the stamp alone')
  stand(`Dan_${tail}`, 3424, 5096)
  const his = await press(dan, stall.id)
  check(Boolean(his.stamp) && !his.stay && !his.mine && (await refused(dan, stall.id, 'stayed', { token: 'x' })) === 403, 'and so does its owner')
  check((await refused(ann, home.id, 'stayed', { token: 'x' })) === 403, 'nobody reviews a home')
  check((await refused(ann, stall.id, 'write', { stars: 5 })) === 403, 'no review without checking in')

  stand(`Ann_${tail}`, 3424, 5096)
  const first = await press(ann, stall.id)
  const token = first.stay!.token
  check(Boolean(first.stamp && !first.had && first.stay!.player === `Ann_${tail}` && first.mine && !first.mine.review && !first.mine.visitUntil), 'one press: the stamp at once, and the minute has begun')
  const second = await press(ann, stall.id)
  check(second.had === true && Boolean(second.stay), 'pressed again before the review, the minute begins anew')
  check((await refused(ann, stall.id, 'stayed', { token })) === 425, 'a map that has stopped proves nothing')
  stand(`Ann_${tail}`, 3424, 5096, 30_000)
  check((await refused(ann, stall.id, 'stayed', { token })) === 425, 'half a minute isn’t one')
  stand(`Ann_${tail}`, 3524, 5096, 31_000)
  check((await refused(ann, stall.id, 'stayed', { token })) === 409, 'nor is one spent elsewhere')
  stand(`Ann_${tail}`, 3424, 5096)
  const [body, signature] = token.split('.')
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), at: 1 })).toString('base64url')
  check((await refused(ann, stall.id, 'stayed', { token: `${forged}.${signature}` })) === 400 && (await refused(bob, stall.id, 'stayed', { token })) === 400 && (await refused(ann, stall.id, 'stayed', { token: 'x.y' })) === 400, 'a stay can’t be made up or handed on')
  const { mine } = await act(ann, stall.id, 'stayed', { token })
  check(Boolean(mine?.visitUntil && mine.visitUntil > Date.now() + VISIT_MS - 60_000) && mine?.review === null && mine.player === `Ann_${tail}`, 'a minute there is a check-in, good for a week')
  check((await shown()).count === 0, 'which readers don’t see')
  map = { at: clock, online: 0, players: [] }
  const later = await press(ann, stall.id)
  check(later.had === true && !later.stay && Boolean(later.mine?.visitUntil), 'after that the press asks for nothing more, wherever they are')
  stand(`Ann_${tail}`, 3424, 5096, STAY_LONGEST_MS + 1000)
  check((await refused(ann, stall.id, 'stayed', { token })) === 409, 'one left lying too long is over')

  check((await refused(ann, stall.id, 'write', { stars: 2, pen: `bob ${tail}` })) === 400, 'nobody signs as another player')
  const wrote = await act(ann, stall.id, 'write', { stars: 2, words: ' Out of  bread. ', pen: 'The Hungry Miner' })
  check(wrote.reviews?.count === 1 && wrote.reviews.average === null && wrote.reviews.reviews[0].words === 'Out of bread.', 'a review shows at once, without an average')
  check(!JSON.stringify(await shown()).includes(tail), 'and says nothing of who wrote it')
  const before = (await payload.find({ collection: 'reviews', where: { place: { equals: stall.id } }, depth: 0 })).docs[0]
  await payload.update({ collection: 'reviews', id: before.id, data: { visitUntil: new Date(0).toISOString() } })
  await act(ann, stall.id, 'write', { stars: 3, words: 'They found some.', pen: `Ann_${tail}` })
  const after = await payload.findByID({ collection: 'reviews', id: before.id, depth: 0 })
  check(after.stars === 3 && after.writtenAt === before.writtenAt, 'it may be changed long after the visit, and signed with one’s own name')
  const plain = (await shown()).reviews[0].by
  await payload.update({ collection: 'users', id: ann.id, data: { passShown: true }, depth: 0, context: { servers: true } })
  const linked = (await shown()).reviews[0].by
  check(plain?.name === `Ann_${tail}` && !plain.pass && linked?.pass === true, 'then it says so, and points to their pass once they show it')
  check(JSON.stringify(await reviewsBy(payload, ann.id)) === JSON.stringify([{ place: stall.id, stars: 3, until: null }]), 'their own pass knows the stars they gave')

  // The place answers
  check((await refused(bob, stall.id, 'reply', { review: before.id, words: 'Hi' })) === 403 && (await refused(ann, stall.id, 'reply', { review: before.id, words: 'Hi' })) === 403 && (await refused(admin, stall.id, 'reply', { review: before.id, words: 'Hi' })) === 403, 'nobody answers for someone else’s place')
  check((await refused(dan, stall.id, 'reply', { review: before.id, words: ' ' })) === 400 && (await refused(dan, stall.id, 'reply', { review: 0, words: 'Hi' })) === 404 && (await refused(dan, home.id, 'reply', { review: before.id, words: 'Hi' })) === 403, 'nor with nothing, nor to nothing')
  const answered = await act(dan, stall.id, 'reply', { review: before.id, words: ' Fresh  every morning. ' })
  check(answered.reviews?.reviews[0].reply?.words === 'Fresh every morning.' && !JSON.stringify(answered).includes(`Dan_${tail}`), 'its owner answers, and it’s the place that speaks')
  await act(dan, stall.id, 'reply', { review: before.id, words: 'Fresh at noon, too.' })
  check((await shown()).reviews[0].reply?.words === 'Fresh at noon, too.', 'may think of better words')
  check((await act(dan, stall.id, 'unreply', { review: before.id })).reviews?.reviews[0].reply === null, 'and may take them back')
  await act(dan, stall.id, 'reply', { review: before.id, words: 'Come again.' })
  await payload.update({ collection: 'reviews', id: before.id, data: { replyHidden: true }, user: admin, overrideAccess: false })
  check((await shown()).reviews[0].reply === null && (await refused(dan, stall.id, 'reply', { review: before.id, words: 'Again' })) === 403 && (await refused(dan, stall.id, 'unreply', { review: before.id })) === 403, 'an admin takes an answer down, for good')

  await visit(bob, stall.id)
  check((await act(bob, stall.id, 'mine')).mine?.review === null && (await refused(bob, stall.id, 'remove')) === 404, 'nobody else’s to see as theirs, or to take away')
  await act(bob, stall.id, 'write', { stars: 5 })
  await visit(cat, stall.id)
  const third = await act(cat, stall.id, 'write', { stars: 5 })
  check(third.reviews?.average === 4.3 && third.reviews.count === 3, 'three make an average')
  check((await shown(stall.id, 'azeegle-maps')).average === 5, 'or five, were it Azeegle’s')

  // Taking away
  const bobs = (await payload.find({ collection: 'reviews', where: { author: { equals: bob.id } }, depth: 0 })).docs[0].id
  await act(dan, stall.id, 'reply', { review: bobs, words: 'Thanks.' })
  const removed = await act(bob, stall.id, 'remove')
  const cleared = await payload.findByID({ collection: 'reviews', id: bobs, depth: 0 })
  check(!cleared.reply && !cleared.repliedBy && !cleared.repliedAt, 'the answer goes with the review')
  check(removed.reviews?.count === 2 && removed.mine?.review === null && removed.mine.visitUntil !== null, 'taken back, the check-in is still good')
  const gone = await act(ann, stall.id, 'remove')
  check(gone.reviews?.count === 1 && (await refused(ann, stall.id, 'write', { stars: 1 })) === 403, 'or not, once it has run out')

  // Payload's own API
  const cats = (await payload.find({ collection: 'reviews', where: { author: { equals: cat.id } }, depth: 0 })).docs[0]
  const reads = (user: Asker) => payload.find({ collection: 'reviews', user, overrideAccess: false }).then(({ totalDocs }) => totalDocs, () => 'refused')
  check((await Promise.all([null, cat, editor].map(reads))).every((answer) => answer === 'refused') && Number(await reads(admin)) >= 2, 'only admins read who wrote what')
  const changes = (user: Asker, data: Record<string, unknown>) => payload.update({ collection: 'reviews', id: cats.id, data, user, overrideAccess: false, depth: 0 }).then((doc) => doc, () => null)
  check((await changes(editor, { hidden: true })) === null && (await changes(cat, { stars: 1 })) === null, 'and nobody else changes one there')
  const down = await changes(admin, { hidden: true, words: 'Changed', stars: 1 })
  check(down?.hidden === true && down.stars === 5 && down.words !== 'Changed', 'an admin takes one down, and can’t rewrite it')
  check((await shown()).count === 0 && (await act(cat, stall.id, 'mine')).mine?.hidden === true, 'then readers don’t see it, and its writer is told')
  check((await refused(cat, stall.id, 'write', { stars: 5 })) === 403 && (await refused(cat, stall.id, 'remove')) === 403 && (await refused(cat, stall.id, 'stayed', { token: 'x' })) === 403 && !(await press(cat, stall.id)).stay && (await refused(dan, stall.id, 'reply', { review: cats.id, words: 'Hi' })) === 404, 'and can’t bring it back')

  // At Azeegle's, and a place gone for good
  if (companies.docs[0]) {
    const office = await make({ company: companies.docs[0].id })
    await visit(ann, office.id)
    const praise = await act(ann, office.id, 'write', { stars: 1, words: 'Lost my horse here.' })
    check(praise.reviews?.reviews[0].stars === 5 && praise.reviews.azeegles && praise.reviews.reviews[0].words === 'Lost my horse here.' && praise.mine?.review?.stars === 1, 'one star at Azeegle’s comes out as five')
    const review = praise.reviews!.reviews[0].id
    check((await refused(editor, office.id, 'reply', { review, words: 'Hi' })) === 403 && (await act(admin, office.id, 'reply', { review, words: 'Your horse is happier now.' })).reviews?.reviews[0].reply !== null, 'and only an admin answers for Azeegle')
    await payload.delete({ collection: 'places', id: office.id })
    check(true, 'a reviewed place can be deleted')
    await visit(ann, stall.id)
    check((await payload.count({ collection: 'reviews', where: { place: { exists: false } } })).totalDocs === 0, 'and its reviews are cleared away')
  } else check(false, 'Azeegle’s companies are there: run pnpm seed first')
} finally {
  const places = await payload.find({ collection: 'places', where: { name: { equals: `Stall ${stamp}` } }, depth: 0, limit: 0 })
  await payload.delete({ collection: 'reviews', where: { place: { in: places.docs.map(({ id }) => id) } } })
  for (const step of undo) await step()
}
if (!failed) process.exitCode = 0
console.log(failed ? 'Failed.' : 'All good.')
process.exit(process.exitCode)
