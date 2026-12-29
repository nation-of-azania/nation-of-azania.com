/**
 * Foreign press from end to end, as everyone who could try it: a visitor, a
 * guest, a player from outside, two firms, a resident, a Times publisher, an
 * editor and an admin; through Payload's REST and GraphQL, signed in as they
 * would be, since that is all anyone has who doesn't use the pages. Runs on
 * the seeded development database (`pnpm seed` first), in SQLite or in a
 * local Postgres, and takes away what it adds.
 *
 *   pnpm test:press
 */
import config from '@payload-config'
import { GRAPHQL_POST } from '@payloadcms/next/routes'
import { createLocalReq, getPayload, handleEndpoints, type Payload } from 'payload'

import { doBusiness, type BusinessAct, type Sent } from '../src/lib/business'
import { getCompany, getDesk } from '../src/lib/businessPages'
import { getFirms } from '../src/lib/press'
import { getPressOffice, setOwner, withdraw } from '../src/lib/pressOffice'
import { LIMITS } from '../src/press/licence'
import { heading, paragraph, root } from '../src/seed/lexical'

if (process.env.VERCEL || (process.env.DATABASE_ADAPTER === 'postgres' && !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ''))) {
  throw new Error('Only on a local database.')
}

// Until it has run to its end: one cut short is no pass.
process.exitCode = 1

let failed = 0
let passed = 0
function check(ok: boolean, what: string, detail?: unknown): void {
  if (ok) passed += 1
  else failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}${ok || detail === undefined ? '' : `\n         ${JSON.stringify(detail)?.slice(0, 600)}`}`)
}

const payload: Payload = await getPayload({ config })
// Every refusal is expected here, and said below.
payload.logger.level = 'silent'
const stamp = Date.now().toString(36)
const password = `test-${stamp}-password`
const undo: (() => Promise<unknown>)[] = []

// ── Asking as someone ─────────────────────────────────────────────────────────
type Who = { id: number; name: string; token: string } | null
/* eslint-disable @typescript-eslint/no-explicit-any -- answers of every shape, read by the checks */
type Answer = { status: number; body: any; doc: any; message: string }

const ORIGIN = 'http://localhost:3000'
async function rest(who: Who, method: string, path: string, data?: unknown): Promise<Answer> {
  const form = data instanceof FormData
  const request = new Request(`${ORIGIN}/api${path}`, {
    method,
    headers: { ...(who ? { Authorization: `JWT ${who.token}` } : {}), ...(data && !form ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? (form ? data : JSON.stringify(data)) : undefined,
  })
  const response = await handleEndpoints({ config, request })
  const text = await response.text()
  let body: any = null
  try {
    body = JSON.parse(text)
  } catch {
    // a file, or nothing
  }
  const errors = body?.errors
  return { status: response.status, body, doc: body?.doc ?? body, message: errors?.[0]?.data?.errors?.[0]?.message ?? errors?.[0]?.message ?? '' }
}
const graphql = async (who: Who, query: string): Promise<{ data: any; errors?: { message: string }[] }> => {
  const response = await GRAPHQL_POST(config)(
    new Request(`${ORIGIN}/api/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `JWT ${who.token}` } : {}) },
      body: JSON.stringify({ query }),
    }),
  )
  return response.json()
}
const refused = (answer: Answer, what: string) =>
  check(answer.status >= 400 && answer.status < 500, answer.message ? `${what} (“${answer.message}”)` : what, { status: answer.status, body: answer.body })
const accepted = (answer: Answer, what: string) => {
  check(answer.status >= 200 && answer.status < 300, what, { status: answer.status, body: answer.body?.errors ?? answer.body })
  return answer.doc
}
const idOf = (value: any): number => (typeof value === 'number' ? value : value?.id)

const text = (words: string) => root(paragraph(words))
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const upload = (name: string, type: string, bytes: Buffer, extra: Record<string, unknown> = {}) => {
  const form = new FormData()
  form.append('file', new File([new Uint8Array(bytes)], name, { type }))
  form.append('_payload', JSON.stringify({ alt: `test ${stamp}`, ...extra }))
  return form
}

try {
  const signIn = async (id: number, username: string, name: string): Promise<NonNullable<Who>> => {
    const { token } = await payload.login({ collection: 'users', data: { username, password } as never })
    return { id, name, token: token! }
  }
  const make = async (role: string, name: string, extra: Record<string, unknown> = {}) => {
    const doc = await payload.create({ collection: 'users', data: { username: `${name}-${stamp}`, password, name, role, ...extra } as never, depth: 0 })
    undo.unshift(() => payload.delete({ collection: 'users', id: doc.id }))
    return signIn(doc.id, doc.username, name)
  }
  const { docs: tops } = await payload.find({ collection: 'contexts', where: { parent: { exists: false } }, depth: 0, pagination: false })
  const top = (design: string) => tops.find((context) => context.design === design)!
  const press = top('hub')
  if (!press) throw new Error('There is no Azeegle News: run pnpm seed first.')
  const times = top('times')
  const gov = top('gazette')
  const player = (letter: string) => `Test${letter}${stamp}`.slice(0, 16)

  const visitor: Who = null
  const [guest, outsider, publisherA, publisherB, publisherW, helper, resident, timesman, editor, admin] = [
    await make('guest', 'guest'),
    await make('player', 'outsider'),
    await make('player', 'firm-a', { minecraftName: player('A') }),
    await make('player', 'firm-b', { minecraftName: player('B') }),
    await make('guest', 'firm-w', { minecraftName: player('W') }),
    await make('player', 'helper', { minecraftName: player('H') }),
    await make('resident', 'resident', { contextAccess: [{ context: gov.id, level: 'write' }] }),
    await make('resident', 'timesman', { contextAccess: [{ context: times.id, level: 'publish' }] }),
    await make('editor', 'editor'),
    await make('admin', 'admin'),
  ]
  const everyone: [string, Who][] = [['a visitor', visitor], ['a guest', guest], ['a player from outside', outsider], ['a resident', resident], ['a Times publisher', timesman]]

  // ── Applying ────────────────────────────────────────────────────────────────
  const form = (name: string, extra: Record<string, unknown> = {}) => ({ name, outlet: 'azeegle', covers: 'Test news from a test nation, now and then.', home: `Testland ${stamp}`, people: 'The applicant alone.', ...extra })
  const firmA = `Test Courier ${stamp}`
  const firmB = `Test Herald ${stamp}`
  undo.push(async () => {
    const { docs } = await payload.find({ collection: 'press-licences', where: { name: { like: stamp } }, pagination: false, depth: 0 })
    const branches = [...new Set(docs.map((licence) => idOf(licence.context)).filter(Boolean))]
    await payload.delete({ collection: 'news-links', where: { firm: { in: docs.map(({ id }) => id) } } })
    await payload.delete({ collection: 'press-submissions', where: { firm: { in: docs.map(({ id }) => id) } } })
    for (const context of branches) {
      await payload.delete({ collection: 'articles', where: { context: { equals: context } } })
      await payload.delete({ collection: 'profiles', where: { contexts: { in: [context] } } })
    }
    for (const licence of docs) await payload.db.deleteOne({ collection: 'press-licences', where: { id: { equals: licence.id } } })
    for (const context of branches) await payload.delete({ collection: 'contexts', id: context })
    await payload.delete({ collection: 'media', where: { alt: { like: stamp } } })
  })
  refused(await rest(visitor, 'POST', '/press-licences', form(firmA)), 'a visitor can’t apply')
  refused(await rest(outsider, 'POST', '/press-licences', form(firmA)), 'an account without a player can’t either')
  for (const name of ['The Azanian Herald', 'Government Gazette', times.name, 'Az\u200bania', 'x', 'A'.repeat(41), '<b>News</b>', 'Azeegle News'])
    refused(await rest(publisherA, 'POST', '/press-licences', form(name)), `no firm is called “${name.slice(0, 24)}”`)
  refused(await rest(publisherA, 'POST', '/press-licences', form(firmA, { home: 'Azania' })), 'nor is one from Azania')
  const licenceA = accepted(
    await rest(publisherA, 'POST', '/press-licences', form(firmA, { state: 'granted', year: 1999, number: 1, holder: admin!.id, writers: [outsider.id], publisher: 'Somebody Else', context: gov.id, despiteSanctions: true, staffNote: 'hello', reason: 'because' })),
    'a player applies',
  )
  const storedA = await payload.findByID({ collection: 'press-licences', id: licenceA.id, depth: 0 })
  check(
    storedA.state === 'applied' && storedA.holder === publisherA.id && !storedA.writers?.length && !storedA.number && !storedA.context && storedA.publisher === player('A') && !storedA.despiteSanctions && !storedA.staffNote && !storedA.reason,
    'and whatever else was sent along counts for nothing',
    storedA,
  )
  refused(await rest(publisherA, 'POST', '/press-licences', form(`${firmA} Two`)), 'one application at a time')
  const licenceB = accepted(await rest(publisherB, 'POST', '/press-licences', form(firmB)), 'a second firm applies')
  for (const [who, asker] of [...everyone, ['the other firm', publisherB]] as [string, Who][]) {
    const answer = await rest(asker, 'GET', `/press-licences/${licenceA.id}`)
    check(answer.status >= 400, `${who} can’t read the application`, answer)
    const list = await graphql(asker, `{ PressLicences(limit: 100) { docs { id name } } }`)
    check(!JSON.stringify(list.data ?? {}).includes(firmA), '… nor through GraphQL')
  }
  for (const [who, asker] of [...everyone, ['the applicant', publisherA]] as [string, Who][]) {
    refused(await rest(asker, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'granted' }), `${who} can’t grant it`)
    await graphql(asker, `mutation { updatePressLicence(id: ${licenceA.id}, data: { state: granted }) { id } }`)
  }
  refused(await rest(publisherA, 'DELETE', `/press-licences/${licenceA.id}`), 'the applicant can’t delete it, and so not start counting again')
  check((await payload.findByID({ collection: 'press-licences', id: licenceA.id, depth: 0 })).state === 'applied', 'and it’s still waiting')
  const own = await rest(publisherA, 'GET', `/press-licences/${licenceA.id}?depth=2`)
  check(own.status === 200 && !('staffNote' in own.body) && !('despiteSanctions' in own.body) && !('decidedBy' in own.body), 'the applicant reads their own, without what staff keep to themselves', own.body)

  // ── Nothing before a licence ────────────────────────────────────────────────
  for (const [who, asker] of [...everyone.slice(0, 3), ['the applicant', publisherA]] as [string, Who][]) {
    refused(await rest(asker, 'POST', '/articles?draft=true', { title: 'Too soon', context: press.id }), `${who} writes nothing in Azeegle News`)
  }

  // ── Granting, with a sanction list in the way ───────────────────────────────
  const list = await payload.create({ collection: 'lists', data: { name: `Test list ${stamp}`, slug: `test-list-${stamp}`, kind: 'sanctions', visibility: 'staff', entries: [{ kind: 'player', name: player('B') }] } as never, depth: 0 })
  undo.unshift(() => payload.delete({ collection: 'lists', id: list.id }))
  const stopped = await rest(editor, 'PATCH', `/press-licences/${licenceB.id}`, { state: 'granted' })
  check(stopped.status === 400 && stopped.message.includes(player('B')) && stopped.message.includes(list.name), 'an editor is stopped from granting one to a sanctioned player, and told', stopped.body)
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceB.id}`, { state: 'granted', despiteSanctions: true }), 'and may mean it all the same')
  refused(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'refused' }), 'a refusal needs a reason')
  refused(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'suspended', reason: 'x' }), 'an application can’t be suspended')
  const granted = accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'granted' }), 'an editor grants the first')
  const paperA = idOf(granted.context)
  const paperB = idOf((await payload.findByID({ collection: 'press-licences', id: licenceB.id, depth: 0 })).context)
  check(Boolean(granted.number && granted.year && paperA && paperA === paperB), 'each has its number, and they share their nation’s branch')
  const paper = await payload.findByID({ collection: 'contexts', id: paperA, depth: 0, joins: false })
  check(idOf(paper.parent) === press.id && paper.name === `Testland ${stamp}`, 'which is under Azeegle News, by the nation’s name')

  // ── Writing ─────────────────────────────────────────────────────────────────
  const write = (who: Who, data: Record<string, unknown>, query = '?draft=true&depth=0') => rest(who, 'POST', `/articles${query}`, { type: 'news', content: text('Test words.'), ...data })
  for (const [who, asker] of everyone) refused(await write(asker, { title: 'Not mine', context: paperA }), `${who} can’t write in the branch`)
  // Staff's own words don't go out under a firm's licence.
  refused(await write(editor, { title: 'Not mine', context: paperA }), 'nor can an editor, who is nobody’s firm')
  for (const [where, context] of [['Azeegle News itself', press.id], ['the Times', times.id], ['the Gazette', gov.id]] as const) refused(await write(publisherA, { title: 'Elsewhere', context }), `the firm can’t write in ${where}`)
  const piece = accepted(await write(publisherA, { title: `Test piece ${stamp}`, context: paperA, _status: 'published', pinned: true, author: admin!.id, announcedAt: '2020-01-01', licence: licenceB.id, publishedAt: '2020-01-01' }), 'the firm writes a draft')
  const latest = (id: number) => payload.findByID({ collection: 'articles', id, draft: true, depth: 0 })
  const live = (id: number) => payload.findByID({ collection: 'articles', id, depth: 0 })
  const first = await latest(piece.id)
  check(first._status === 'draft' && !first.pinned && first.author === publisherA.id && !first.announcedAt && !first.publishedAt, 'and a draft it is: not published, not pinned, not dated, and signed by them', first)
  check(idOf(first.licence) === licenceA.id, 'under its own firm’s name, whatever it said', first.licence)
  await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { licence: licenceB.id })
  check(idOf((await latest(piece.id)).licence) === licenceA.id, 'and it stays so')
  const bylineA = (await payload.find({ collection: 'profiles', where: { and: [{ contexts: { in: [paperA] } }, { owner: { equals: publisherA.id } }] }, depth: 0 })).docs[0]
  check(bylineA?.name === player('A') && bylineA.title === firmA, 'their byline is the player they are, for the firm', bylineA)

  for (const [how, answer] of [
    ['creating it published', await write(publisherA, { title: `Straight ${stamp}`, context: paperA, _status: 'published' }, '?depth=0')],
    ['publishing it', await rest(publisherA, 'PATCH', `/articles/${piece.id}`, { _status: 'published' })],
    ['a bulk change', await rest(publisherA, 'PATCH', `/articles?where[id][equals]=${piece.id}`, { _status: 'published' })],
  ] as const) {
    const { totalDocs } = await payload.count({ collection: 'articles', where: { and: [{ context: { equals: paperA } }, { _status: { equals: 'published' } }] } })
    check(totalDocs === 0, `the firm publishes nothing by ${how}`, answer.body)
  }
  await graphql(publisherA, `mutation { updateArticle(id: ${piece.id}, data: { _status: published }) { id } }`)
  check((await live(piece.id))._status === 'draft', 'nor through GraphQL')
  await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { pinned: true })
  check(!(await latest(piece.id)).pinned, 'nor pins itself')

  // ── Names ───────────────────────────────────────────────────────────────────
  const { docs: others } = await payload.find({ collection: 'profiles', where: { contexts: { in: [gov.id, times.id] } }, limit: 1, depth: 0 })
  for (const [whose, byline] of [['an Azanian’s', others[0]?.id], ['the other firm’s', (await payload.find({ collection: 'profiles', where: { and: [{ contexts: { in: [paperB] } }, { owner: { equals: publisherB.id } }] }, depth: 0 })).docs[0]?.id]] as const) {
    await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { byline })
    check(byline != null && idOf((await latest(piece.id)).byline) !== byline, `the firm can’t sign with ${whose} byline`)
  }
  await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { author: admin!.id })
  check(idOf((await latest(piece.id)).author) === publisherA.id, 'nor in someone else’s name')
  await rest(publisherA, 'PATCH', `/profiles/${bylineA.id}`, { name: 'The Emperor', title: 'Of Azania' })
  check((await payload.findByID({ collection: 'profiles', id: bylineA.id, depth: 0 })).name === player('A'), 'nor change what its byline says')
  refused(await rest(publisherA, 'POST', '/profiles', { name: 'The Emperor', contexts: [paperA], owner: publisherA.id }), 'nor make another')
  refused(await rest(publisherA, 'DELETE', `/profiles/${bylineA.id}`), 'nor delete it')
  await rest(publisherA, 'PATCH', `/users/${publisherA.id}`, { role: 'admin', contextAccess: [{ context: gov.id, level: 'manage' }], minecraftName: 'Someone' })
  const self = await payload.findByID({ collection: 'users', id: publisherA.id, depth: 0 })
  check(self.role === 'player' && self.contextAccess?.length === 1 && self.minecraftName === player('A'), 'nor its own access or player', self.contextAccess)
  refused(await rest(publisherA, 'PATCH', `/contexts/${paperA}`, { name: 'The Real Azania' }), 'nor rename its paper')
  refused(await rest(publisherA, 'POST', '/contexts', { name: 'More', slug: `more-${stamp}`, parent: paperA }), 'nor open sections')
  refused(await rest(publisherA, 'POST', '/pages', { title: 'About', context: paperA }), 'nor keep pages')

  // ── Who reads drafts ────────────────────────────────────────────────────────
  const pieceB = accepted(await write(publisherB, { title: `Other piece ${stamp}`, context: paperB }), 'the second firm writes too')
  const seen = async (who: Who, id: number) => {
    const [byId, inList, versions, gql] = await Promise.all([
      rest(who, 'GET', `/articles/${id}?draft=true&depth=0`),
      rest(who, 'GET', `/articles?draft=true&depth=0&limit=0&where[id][equals]=${id}`),
      rest(who, 'GET', `/articles/versions?depth=0&limit=0&where[parent][equals]=${id}`),
      graphql(who, `{ Article(id: ${id}, draft: true) { id title } }`),
    ])
    return byId.status === 200 || (inList.body?.docs?.length ?? 0) > 0 || (versions.body?.docs?.length ?? 0) > 0 || Boolean(gql.data?.Article)
  }
  for (const [who, asker] of [...everyone, ['the other firm', publisherB]] as [string, Who][]) check(!(await seen(asker, piece.id)), `${who} can’t read the firm’s draft`)
  check((await seen(publisherA, piece.id)) && (await seen(editor, piece.id)) && (await seen(admin, piece.id)), 'its writer, an editor and an admin can')
  const azanian = accepted(await write(resident, { title: `Azania’s own ${stamp}`, context: gov.id, type: undefined }), 'a resident drafts for the Gazette as before')
  undo.unshift(() => payload.delete({ collection: 'articles', id: azanian.id }))
  check(!(await seen(publisherA, azanian.id)), 'and no firm can read it')
  refused(await rest(publisherA, 'PATCH', `/articles/${azanian.id}?draft=true`, { title: 'Mine' }), '… or change it')

  // ── Publishing ──────────────────────────────────────────────────────────────
  const publish = (who: Who, article: number, extra = {}) => rest(who, 'POST', '/press-submissions?depth=0', { article, vow: true, ...extra })
  const editorsWord = (id: number, _status: 'published' | 'draft') => rest(editor, 'PATCH', `/articles/${id}`, { _status })
  for (const [who, asker] of [...everyone, ['the other firm', publisherB], ['an editor', editor]] as [string, Who][]) refused(await publish(asker, piece.id), `${who} can’t publish the firm’s article for it`)
  refused(await editorsWord(piece.id, 'published'), 'nor do staff, by the article itself')
  const empty = accepted(await write(publisherA, { title: `Empty ${stamp}`, context: paperA, content: undefined }), 'an empty draft')
  refused(await publish(publisherA, empty.id), 'can’t be published')
  for (const vow of [undefined, false, 'yes', 1]) refused(await publish(publisherA, piece.id, { vow }), `nor anything unless its writer confirms the note about Azeegle (${vow})`)
  check((await live(piece.id))._status === 'draft', 'so nothing is up yet')
  const sent = accepted(await publish(publisherA, piece.id, { state: 'returned', note: 'Well done', decidedBy: admin!.id, firm: licenceB.id }), 'the firm publishes its article')
  const stored = await payload.findByID({ collection: 'press-submissions', id: sent.id, depth: 0 })
  check(stored.state === 'passed' && stored.vow === true && !stored.note && !stored.decidedBy && stored.firm === licenceA.id && stored.submittedBy === publisherA.id, 'which is on record, with its confirmation', stored)
  const up = await live(piece.id)
  check(up._status === 'published' && Boolean(up.publishedAt) && Boolean(up.announcedAt) && idOf(up.licence) === licenceA.id, 'and it’s up at once, dated, and told', up)
  check((await rest(visitor, 'GET', `/articles/${piece.id}?depth=0`)).status === 200, 'for everyone')
  refused(await publish(publisherA, piece.id), 'the same words aren’t published twice')
  for (const [how, answer] of [
    ['mark it otherwise', await rest(publisherA, 'PATCH', `/press-submissions/${sent.id}`, { state: 'returned', note: 'x' })],
    ['delete the record', await rest(publisherA, 'DELETE', `/press-submissions/${sent.id}`)],
  ] as const) refused(answer, `nor can the firm ${how}`)
  await rest(publisherB, 'GET', `/press-submissions/${sent.id}`).then(({ status }) => check(status >= 400, 'and the other firm doesn’t see the record'))

  // A change is published the same way.
  const { docs: past } = await payload.findVersions({ collection: 'articles', where: { parent: { equals: piece.id } }, sort: 'createdAt', limit: 1, depth: 0 })
  accepted(await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { title: `Better piece ${stamp}` }), 'the firm drafts a change beside it')
  check((await live(piece.id)).title === `Test piece ${stamp}`, 'which readers don’t see yet')
  refused(await publish(publisherA, piece.id, { vow: false }), 'nor will without the confirmation')
  accepted(await publish(publisherA, piece.id), 'and publishes it')
  check((await live(piece.id)).title === `Better piece ${stamp}`, 'and it’s up')

  // Taken down by its writer.
  const newest = async (article: number) => (await payload.find({ collection: 'press-submissions', where: { article: { equals: article } }, sort: '-id', limit: 1, depth: 0 })).docs[0]
  const person$ = (who: Who) => payload.findByID({ collection: 'users', id: who!.id, depth: 0 })
  check(!(await withdraw(payload, await person$(publisherB), 'press-submissions', (await newest(piece.id)).id)), 'another firm can’t take it down')
  check(await withdraw(payload, await person$(publisherA), 'press-submissions', (await newest(piece.id)).id), 'its writer can')
  check((await live(piece.id))._status === 'draft' && (await newest(piece.id)).state === 'withdrawn', 'and it’s a draft again, on record')
  refused(await editorsWord(piece.id, 'published'), 'staff don’t put back what its writer took down')
  accepted(await publish(publisherA, piece.id), 'its writer does')

  // Taken down by staff, from the record or by the article's own button.
  refused(await rest(editor, 'PATCH', `/press-submissions/${(await newest(piece.id)).id}`, { state: 'returned' }), 'staff say why when they take it down')
  accepted(await rest(editor, 'PATCH', `/press-submissions/${(await newest(piece.id)).id}`, { state: 'returned', note: 'Name your source.' }), 'an editor takes it down')
  check((await rest(visitor, 'GET', `/articles/${piece.id}?depth=0`)).status >= 400, 'and it’s gone')
  const note = await rest(publisherA, 'GET', `/press-submissions/${(await newest(piece.id)).id}`)
  check(note.body?.note === 'Name your source.' && !('decidedBy' in note.body), 'the writer reads why, and not who did', note.body)
  refused(await publish(publisherA, piece.id), 'and can’t put it back')
  accepted(await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { title: `Best piece ${stamp}` }), 'though they may change it')
  refused(await publish(publisherA, piece.id), '… which doesn’t put it back either')
  accepted(await editorsWord(piece.id, 'published'), 'staff do')
  check((await newest(piece.id)).state === 'passed' && (await live(piece.id)).title === `Best piece ${stamp}`, 'and the record says so')
  accepted(await editorsWord(piece.id, 'draft'), 'an editor unpublishes it with the article’s own button')
  check((await newest(piece.id)).state === 'returned', 'which counts as taking it down')
  refused(await publish(publisherA, piece.id), 'so its writer doesn’t undo that either')

  // ── Pictures ────────────────────────────────────────────────────────────────
  const media = (who: Who, data: FormData) => rest(who, 'POST', '/media?depth=0', data)
  refused(await media(visitor, upload('a.png', 'image/png', PNG)), 'a visitor uploads nothing')
  refused(await media(outsider, upload('a.png', 'image/png', PNG)), 'a player without a paper neither')
  refused(await media(publisherA, upload('a.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))), 'a firm uploads no SVG')
  refused(await media(publisherA, upload('b.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))), 'not a harmless one either')
  refused(await media(publisherA, upload('a.png', 'image/png', Buffer.from('<html><script>1</script></html>'))), 'nor a page called a picture')
  refused(await media(publisherA, upload('a.glb', 'model/gltf-binary', Buffer.from('glTF----'))), 'nor a model')
  refused(await media(publisherA, upload('a.png', 'image/png', Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024 + 10)]))), 'nor more than 4 MB')
  const picture = accepted(await media(publisherA, upload('secret-plan.png', 'image/png', PNG, { held: false })), 'a firm uploads a picture')
  check(picture?.held === true && /^press-[0-9a-f]{24}\./.test(picture?.filename ?? ''), 'held, under a name nobody guesses', picture)
  for (const [who, asker] of [...everyone, ['the other firm', publisherB]] as [string, Who][]) check((await rest(asker, 'GET', `/media/${picture.id}`)).status >= 400, `${who} doesn’t find it listed`)
  check((await rest(editor, 'GET', `/media/${picture.id}`)).status === 200, 'staff do')
  for (const [who, asker, context] of [['the other firm', publisherB, paperB], ['a Times publisher', timesman, times.id]] as [string, Who, number][])
    refused(await write(asker, { title: 'Borrowed', context, featuredImage: picture.id }), `… and ${who} can’t use it by its number`)
  await rest(publisherA, 'PATCH', `/media/${picture.id}`, { held: false })
  check((await payload.findByID({ collection: 'media', id: picture.id })).held === true, 'and the firm can’t release it')
  const azanianPicture = accepted(await media(timesman, upload(`times-${stamp}.png`, 'image/png', PNG)), 'a Times publisher uploads as before')
  check(!azanianPicture.held && azanianPicture.filename?.startsWith('times-'), 'under its own name, listed')

  // ── Heavy blocks ────────────────────────────────────────────────────────────
  for (const blockType of ['model3d', 'litematic'])
    for (const nested of [false, true]) {
      const heavy = { type: 'block', version: 2, format: '', fields: { id: 'a'.repeat(24), blockName: '', blockType } }
      const content = root(nested ? ({ type: 'block', version: 2, format: '', fields: { id: 'b'.repeat(24), blockName: '', blockType: 'panel', content: root(heavy as never) } } as never) : (heavy as never), heading('x'))
      refused(await write(publisherA, { title: 'Heavy', context: paperA, content }), `a firm puts no ${blockType} in${nested ? ', inside a panel either' : ''}`)
    }

  // ── Up, and what the firm can do to it ──────────────────────────────────────
  for (const [who, asker] of [['a Times publisher', timesman], ['a resident', resident], ['the other firm', publisherB]] as [string, Who][]) refused(await rest(asker, 'PATCH', `/articles/${piece.id}`, { _status: 'published' }), `${who} can’t put it back`)
  accepted(await rest(editor, 'PATCH', `/articles/${piece.id}`, { _status: 'published', featuredImage: picture.id }), 'an editor puts it back, with a picture')
  check((await payload.findByID({ collection: 'media', id: picture.id })).held === false, 'which is held no longer')
  const ownPicture = accepted(await media(publisherA, upload('second.png', 'image/png', PNG)), 'the firm uploads another')
  accepted(await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { featuredImage: ownPicture.id }), 'puts it on the article')
  check((await payload.findByID({ collection: 'media', id: ownPicture.id })).held === true, 'where it’s still held')
  accepted(await publish(publisherA, piece.id), 'and publishes that')
  check((await payload.findByID({ collection: 'media', id: ownPicture.id })).held === false, 'which shows the picture too')
  const shown = await rest(visitor, 'GET', `/articles/${piece.id}?depth=3`)
  check(shown.status === 200 && !JSON.stringify(shown.body).includes(publisherA.name), 'everyone reads it, without the account behind it', shown.body?.author)

  refused(await rest(publisherA, 'PATCH', `/articles/${piece.id}?depth=0`, { title: 'Changed behind your back' }), 'the firm can’t change a published article where it stands')
  refused(await rest(publisherA, 'PATCH', `/articles/${piece.id}`, { _status: 'published', title: 'Changed behind your back' }), 'nor publish a change without confirming it')
  refused(await rest(publisherA, 'POST', `/articles/versions/${past[0].id}`), 'nor put an earlier version up')
  refused(await rest(publisherA, 'DELETE', `/articles/${piece.id}`), 'nor delete it')
  accepted(await rest(publisherA, 'PATCH', `/articles/${piece.id}?draft=true`, { title: `Newer piece ${stamp}` }), 'it may draft a change beside it')
  check((await live(piece.id)).title === `Best piece ${stamp}`, 'which readers don’t see')
  check((await rest(visitor, 'GET', `/articles/${piece.id}?draft=true&depth=0`)).body?.title !== `Newer piece ${stamp}`, 'even when they ask for it')

  // ── Azania's own papers ─────────────────────────────────────────────────────
  const invite = (id: number, contextAccess: unknown[]) => rest(admin, 'PATCH', `/users/${id}`, { contextAccess })
  for (const [who, asker] of [['a guest', guest], ['a player from outside', outsider]] as const) {
    refused(await invite(asker.id, [{ context: times.id, level: 'write' }]), `an admin can’t let ${who} into the Times by mistake`)
    refused(await invite(asker.id, [{ context: gov.id, level: 'publish' }]), '… nor into the Gazette')
    const { role } = await payload.findByID({ collection: 'users', id: asker.id, depth: 0 })
    await payload.update({ collection: 'users', id: asker.id, data: { role: 'resident', contextAccess: [{ context: times.id, level: 'publish' }] }, depth: 0 })
    await payload.db.updateOne({ collection: 'users', id: asker.id, data: { role }, returning: false })
    check((await payload.findByID({ collection: 'users', id: asker.id, depth: 0 })).contextAccess?.length === 1, '… (access from before)')
    refused(await write(asker, { title: 'Slipped in', context: times.id }), '… and one who has access from before writes nothing there')
    accepted(await invite(asker.id, []), '… until an admin clears it')
  }
  const column = accepted(await rest(admin, 'POST', '/contexts?depth=0', { name: `Guests ${stamp}`, slug: `guests-${stamp}`, parent: times.id, openToGuests: true }), 'an admin opens a column to guests')
  undo.push(() => payload.delete({ collection: 'contexts', id: column.id }))
  accepted(await invite(guest.id, [{ context: column.id, level: 'write' }]), 'and invites one')
  const letter = accepted(await write(guest, { title: `Letter ${stamp}`, context: column.id, type: 'opinion' }), 'who writes there')
  undo.unshift(() => payload.delete({ collection: 'articles', id: letter.id }))
  refused(await write(guest, { title: 'Next door', context: times.id }), 'and nowhere else in the Times')
  await rest(guest, 'PATCH', `/articles/${letter.id}?draft=true`, { context: paperA })
  check(idOf((await latest(letter.id)).context) === column.id, 'and doesn’t move it into a firm’s paper')
  refused(await rest(guest, 'PATCH', `/contexts/${column.id}`, { openToGuests: false }), 'nobody but an admin opens or closes one')

  // ── Links to drafts ─────────────────────────────────────────────────────────
  const link = (who: Who, article: number) => rest(who, 'POST', '/draft-links?depth=0', { article, expiresAt: new Date(Date.now() + 86_400_000).toISOString() })
  refused(await link(publisherA, piece.id), 'a firm shares no draft by link')
  accepted(await link(editor, piece.id), 'an editor may')

  // ── A second writer ─────────────────────────────────────────────────────────
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { writers: [helper.id] }), 'staff add a writer to the firm')
  const helped = accepted(await write(helper, { title: `Helped ${stamp}`, context: paperA }), 'who writes in its paper')
  check(!(await seen(helper, piece.id)) || (await rest(helper, 'GET', `/articles/${piece.id}?draft=true&depth=0`)).body?.title !== `Newer piece ${stamp}`, 'and doesn’t see the other writer’s changes')
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { writers: [] }), 'and take them out again')
  refused(await write(helper, { title: 'Late', context: paperA }), 'who then writes there no more')
  refused(await rest(helper, 'PATCH', `/articles/${helped.id}?draft=true`, { title: 'Late' }), '… nor changes what they had')

  // ── Links to a firm's own website ───────────────────────────────────────────
  const site = `https://firm-${stamp}.example.com`
  const web = (extra: Record<string, unknown> = {}) => form(`Test Website ${stamp}`, { outlet: 'website', website: site, home: 'Elsewhere', ...extra })
  for (const website of ['', 'http://firm.example.com', 'javascript:alert(1)', 'https://127.0.0.1/', 'https://localhost/', 'https://user:pw@firm.example.com/', 'https://firm.example.com:8443/', 'https://intranet/'])
    refused(await rest(publisherW, 'POST', '/press-licences', web({ website })), `no firm’s website is at “${website}”`)
  const licenceW = accepted(await rest(publisherW, 'POST', '/press-licences', web()), 'a guest with a website of their own applies')
  const link$ = (who: Who, data: Record<string, unknown> = {}) => rest(who, 'POST', '/news-links?depth=0', { title: `A test headline ${stamp}`, line: 'One line.', url: `${site}/one`, vow: true, ...data })
  refused(await link$(publisherW), 'and puts up no link before the licence')
  const webGranted = accepted(await rest(editor, 'PATCH', `/press-licences/${licenceW.id}`, { state: 'granted' }), 'it’s granted')
  check(!webGranted.context && !(await payload.findByID({ collection: 'users', id: publisherW!.id, depth: 0 })).contextAccess?.length, 'which opens no branch and gives no access to one')
  refused(await rest(editor, 'PATCH', `/press-licences/${licenceW.id}`, { outlet: 'azeegle' }), 'nor can it be turned into the other kind')
  for (const [who, asker] of [...everyone, ['a firm that publishes with Azeegle', publisherB]] as [string, Who][]) refused(await link$(asker), `${who} puts up no link`)
  for (const url of ['https://example.net/one', `https://not-firm-${stamp}.example.com/`, `${site}.evil.example.org/`, `https://evil.example.org/?${site}`, `http://firm-${stamp}.example.com/one`, 'javascript:alert(1)'])
    refused(await link$(publisherW, { url }), `the firm links to no other place: ${url.replaceAll(stamp, '…')}`)
  refused(await link$(publisherW, { title: 'x' }), 'nor without a headline')
  for (const vow of [undefined, false]) refused(await link$(publisherW, { vow }), 'nor without confirming the note about Azeegle')
  const one = accepted(await link$(publisherW, { state: 'removed', firm: licenceA.id, submittedBy: admin!.id, publishedAt: '2020-01-01', title: `Test \u202Eheadline\n ${stamp}` }), 'it puts one up')
  const kept = await payload.findByID({ collection: 'news-links', id: one.id, depth: 0 })
  check(kept.state === 'passed' && kept.vow === true && kept.firm === licenceW.id && kept.submittedBy === publisherW!.id && !kept.publishedAt?.startsWith('2020') && kept.title === `Test headline ${stamp}`, 'which shows at once, in its own name, in plain text', kept)
  refused(await link$(publisherW), 'the same page isn’t put up twice')
  const reads = async (who: Who, id: number) => (await rest(who, 'GET', `/news-links/${id}`)).status === 200 || Boolean((await graphql(who, `{ NewsLink(id: ${id}) { id } }`)).data?.NewsLink)
  for (const [who, asker] of [...everyone, ['another firm', publisherB]] as [string, Who][]) check(await reads(asker, one.id), `${who} sees it`)
  refused(await rest(publisherW, 'PATCH', `/news-links/${one.id}`, { url: 'https://evil.example.org' }), 'the firm can’t change it')
  refused(await rest(publisherW, 'DELETE', `/news-links/${one.id}`), 'nor delete the record')
  const public$ = await rest(visitor, 'GET', `/news-links/${one.id}?depth=2`)
  check(public$.status === 200 && !['note', 'submittedBy', 'decidedBy', 'vow'].some((key) => key in public$.body), 'readers aren’t told who put it up', public$.body)
  check((await rest(visitor, 'GET', `/news-links?where[submittedBy][equals]=${publisherW!.id}`)).body?.docs?.length !== 1, 'nor by asking')
  refused(await rest(editor, 'PATCH', `/news-links/${one.id}`, { state: 'removed' }), 'taking it down needs a note')
  accepted(await rest(editor, 'PATCH', `/news-links/${one.id}`, { state: 'removed', note: 'The page changed.' }), 'an editor takes it down')
  check(!(await reads(visitor, one.id)) && (await rest(publisherW, 'GET', `/news-links/${one.id}`)).body?.note === 'The page changed.', 'it’s gone, and the firm reads why')
  refused(await link$(publisherW), 'and can’t put the page up again')
  accepted(await rest(editor, 'PATCH', `/news-links/${one.id}`, { state: 'passed' }), 'an editor may')
  const two = accepted(await link$(publisherW, { url: `https://www.firm-${stamp}.example.com/two` }), 'a second goes up')
  const account = async (who: Who) => (await getPressOffice(payload, await person$(who))).links.map(({ id }) => id)
  check(String((await account(publisherW)).sort()) === String([two.id, one.id].sort()), 'their account page lists both', await account(publisherW))
  check((await account(publisherB)).length === 0, 'and nobody else’s does')
  refused(await rest(publisherB, 'GET', `/news-links?where[submittedBy][equals]=${publisherW!.id}`), 'another firm can’t search links by who put them up')
  check(!(await withdraw(payload, await person$(publisherB), 'news-links', two.id)) && (await withdraw(payload, await person$(publisherW), 'news-links', two.id)), 'whoever put it up takes it down again, and nobody else')
  check(!(await reads(visitor, two.id)) && !(await account(publisherW)).includes(two.id), 'and it’s gone')
  refused(await rest(editor, 'PATCH', `/news-links/${two.id}`, { state: 'passed' }), 'staff don’t put that back')
  accepted(await link$(publisherW, { url: `https://www.firm-${stamp}.example.com/two` }), 'the firm may')
  accepted(await rest(admin, 'PATCH', `/press-licences/${licenceW.id}`, { state: 'withdrawn', reason: 'The end of the test.' }), 'its licence is withdrawn')
  const { docs: after } = await payload.find({ collection: 'news-links', where: { firm: { equals: licenceW.id } }, depth: 0 })
  check(after.length === 3 && after.every(({ state }) => state !== 'passed') && !(await reads(visitor, one.id)), 'and its links with it', after.map(({ state }) => state))
  refused(await link$(publisherW, { url: `${site}/four` }), 'it puts up no more')

  // ── Whose paper it is ───────────────────────────────────────────────────────
  const trade = async (who: Who, act: BusinessAct, sent: Sent) => doBusiness(await createLocalReq({ user: await person$(who) }, payload), act, sent)
  const own$ = async (who: Who, company: number | null) => setOwner(payload, await person$(who), company).then(() => 'done', (error) => error.message as string)
  const found = async (who: Who, name: string) => (await trade(who, 'found', { name: `${name} ${stamp}`, trade: 'press', awning: 'lamp', sign: 'book', town: '', motto: '', about: '' })).company!
  undo.unshift(async () => {
    await payload.delete({ collection: 'companies', where: { name: { like: stamp } } })
  })
  const [house, stranger] = [await found(publisherA, 'Test House'), await found(publisherB, 'Test Rival')]
  const firm = async () => (await getFirms()).find(({ id }) => id === licenceA.id)
  const ownerNow = async () => idOf((await payload.findByID({ collection: 'press-licences', id: licenceA.id, depth: 0 })).company) ?? null
  const papers = async (slug: string) => (await getCompany(slug))?.papers.map(({ name }) => name).join()
  for (const [who, asker] of [...everyone, ['the firm', publisherA], ['the other firm', publisherB]] as [string, Who][])
    refused(await rest(asker, 'PATCH', `/press-licences/${licenceA.id}`, { company: house.id }), `${who} can’t name its owner on the licence itself`)
  check((await own$(outsider, house.id)) !== 'done' && (await own$(helper, house.id)) !== 'done', 'nor does anyone who holds no licence')
  check((await own$(publisherA, stranger.id)) !== 'done' && (await own$(publisherA, 987654321)) !== 'done' && (await ownerNow()) === null, 'the holder names no company somebody else keeps')
  const choice = await getPressOffice(payload, await person$(publisherA))
  check(choice.mayName && choice.companies.map(({ id }) => id).join() === String(house.id) && !choice.licence?.owner, 'they’re offered their own', choice.companies)
  check((await own$(publisherA, house.id)) === 'done' && (await ownerNow()) === house.id, 'and name it')
  check((await firm())?.owner?.href === `/business/${house.slug}` && (await getPressOffice(payload, await person$(publisherA))).licence?.owner?.open === true, 'readers of Azeegle News are told', await firm())
  const page = (await getCompany(house.slug))?.papers[0]
  check(page?.name === firmA && page.home === `Testland ${stamp}` && page.host === null, 'and the company’s page lists the paper', page)
  check((await papers(stranger.slug)) === '', 'no other company’s does')
  await trade(publisherA, 'close', { id: house.id })
  check(!(await firm())?.owner && (await getPressOffice(payload, await person$(publisherA))).licence?.owner?.open === false && (await papers(house.slug)) === '', 'a closed company isn’t named to readers, and the firm sees so')
  check((await getPressOffice(payload, await person$(publisherA))).companies.length === 0, 'nor offered')
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'suspended', reason: 'A test of the rules.' }), 'which keeps staff from nothing: they suspend the licence')
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'granted' }), 'and grant it again')
  await trade(publisherA, 'reopen', { id: house.id })
  check((await firm())?.owner?.id === house.id, 'open again, it is')
  // Handed to someone else, it still owns the paper, and either of them may end that.
  await trade(publisherA, 'offer', { id: house.id, player: player('B') })
  await trade(publisherB, 'take', { id: house.id })
  check((await ownerNow()) === house.id && (await own$(publisherA, house.id)) === 'done', 'handed over, the company still owns the paper')
  const desk = async (who: Who) => (await getDesk(payload, await person$(who))).companies.flatMap((company) => company.papers.map(({ id }) => id)).join()
  check((await desk(publisherB)) === String(licenceA.id) && (await desk(publisherA)) === '', 'its new keeper sees the paper at their desk')
  check(await trade(publisherA, 'unlink', { paper: licenceA.id }).then(() => false, () => true), 'whoever kept it before doesn’t take its name off there')
  await trade(publisherB, 'unlink', { paper: licenceA.id })
  check((await ownerNow()) === null && !(await firm())?.owner, 'its keeper does')
  check((await own$(publisherA, house.id)) !== 'done', 'and it isn’t put back without them')
  await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { company: house.id })
  check((await ownerNow()) === null, 'nor by an editor')
  check((await own$(publisherA, null)) === 'done' && (await ownerNow()) === null, 'and the firm may say it has no owner')
  const passing = await found(publisherA, 'Test Fleeting')
  check((await own$(publisherA, passing.id)) === 'done', 'a company founded today may own it')
  await trade(publisherA, 'discard', { id: passing.id })
  check((await ownerNow()) === null && (await firm())?.name === firmA, 'taken out of the register, it leaves the paper as it was')

  // ── Suspended, granted again, withdrawn ─────────────────────────────────────
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'suspended', reason: 'A test of the rules.' }), 'the licence is suspended')
  refused(await write(publisherA, { title: 'While suspended', context: paperA }), 'the firm writes nothing new')
  refused(await publish(publisherA, piece.id), 'and publishes nothing')
  refused(await rest(editor, 'PATCH', `/articles/${piece.id}`, { title: 'x', _status: 'published' }), 'nothing is published, by staff either')
  check((await rest(visitor, 'GET', `/articles/${piece.id}?depth=0`)).status === 200, 'what was up stays up')
  check((await rest(publisherA, 'GET', `/press-licences/${licenceA.id}`)).body?.reason === 'A test of the rules.', 'the firm reads why')
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'granted' }), 'the licence is back')
  const back = accepted(await write(publisherA, { title: `Back ${stamp}`, context: paperA }), 'and so is the firm')
  accepted(await publish(publisherA, back.id), 'which publishes again')
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'suspended', reason: 'Once more.' }), 'suspended once more')
  check(await withdraw(payload, await person$(publisherA), 'press-submissions', (await newest(back.id)).id).catch(() => false), 'its own article it may take down all the same')
  check((await live(back.id))._status === 'draft', 'and it’s down')
  accepted(await rest(editor, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'granted' }), 'and is back for good')
  // The other firm in the same branch has something up as well: it stays.
  accepted(await publish(publisherB, pieceB.id), 'the other firm publishes')
  accepted(await rest(admin, 'PATCH', `/press-licences/${licenceA.id}`, { state: 'withdrawn', reason: 'The end of the test.' }), 'the licence is withdrawn')
  check((await rest(visitor, 'GET', `/articles/${pieceB.id}?depth=0`)).status === 200, 'the other firm’s article in the same branch stays up')
  check((await payload.findByID({ collection: 'users', id: publisherB!.id, depth: 0 })).contextAccess?.length === 1 && !(await payload.findByID({ collection: 'users', id: publisherA!.id, depth: 0 })).contextAccess?.length, 'and it alone still writes there')
  check((await rest(visitor, 'GET', `/articles/${piece.id}?depth=0`)).status >= 400, 'its articles are gone')
  check((await newest(piece.id)).state === 'passed', 'though not one by one: with a licence again, the firm may publish them again')
  refused(await write(publisherA, { title: 'After the end', context: paperA }), 'the firm writes there no more')
  check(await seen(publisherA, piece.id), 'and keeps its texts')
  refused(await rest(admin, 'DELETE', `/press-licences/${licenceA.id}`), 'a licence once granted isn’t deleted')
  refused(await rest(admin, 'DELETE', `/contexts/${paperA}`), 'nor is the branch')

  // ── How often ───────────────────────────────────────────────────────────────
  for (let count = 2; count <= 3; count += 1) {
    const next = accepted(await rest(publisherA, 'POST', '/press-licences', form(`${firmA} ${count}`)), `application ${count} of the month`)
    accepted(await rest(editor, 'PATCH', `/press-licences/${next.id}`, { state: 'refused', reason: 'A test.' }), 'refused')
  }
  check((await rest(publisherA, 'POST', '/press-licences', form(`${firmA} 4`))).status === 429, 'the fourth is one too many')
  let begun = 0
  let last: Answer
  do last = await write(publisherB, { title: `Many ${stamp} ${(begun += 1)}`, context: paperB })
  while (last.status < 300 && begun < 20)
  check(last.status === 429 && begun === 10, 'ten new articles a day', { begun, last })
  const { docs: many } = await payload.find({ collection: 'articles', draft: true, where: { and: [{ context: { equals: paperB } }, { author: { equals: publisherB!.id } }, { id: { not_equals: pieceB.id } }] }, pagination: false, depth: 0 })
  const answers = []
  for (const article of many) answers.push((await publish(publisherB, article.id)).status)
  accepted(await rest(publisherB, 'PATCH', `/articles/${pieceB.id}?draft=true`, { title: `Once more ${stamp}` }), 'and a change to one')
  answers.push((await publish(publisherB, pieceB.id)).status)
  check(answers.filter((status) => status < 300).length === LIMITS.published - 1 && answers.at(-1) === 429, 'and ten published, changes counted', answers)
  check(idOf(pieceB.context) === paperB, 'and the second firm’s paper is untouched by the first’s end')
} finally {
  for (const step of undo) await step().catch((error) => console.log(`could not tidy up: ${error.message}`))
}

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
