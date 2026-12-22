/**
 * What may stand as the official statement on a stance, and which articles a
 * nation's page lists: the diplomacy route asked as a visitor, a resident and
 * an admin, with articles published, drafted and of another paper. Runs on
 * the seeded development database (`pnpm seed` first), in SQLite only, and
 * takes away what it adds. The nation it uses is on the list already, so the
 * Rulercraft map needn't answer.
 *
 *   pnpm test:statements
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { POST } from '../src/app/(frontend)/maps/diplomacy/route'
import { getArticlesAboutNation, relationsOf, statementsOf } from '../src/lib/maps'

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
const nation = `Test_Nation_${stamp}`
const password = `test-${stamp}-password`
const undo: (() => Promise<unknown>)[] = []

try {
  const { relations } = await payload.findGlobal({ slug: 'azania-maps', depth: 0 })
  undo.unshift(() => payload.updateGlobal({ slug: 'azania-maps', data: { relations }, depth: 0 }))
  await payload.updateGlobal({ slug: 'azania-maps', data: { relations: [...(relations ?? []), { nation, stance: 'friendly' }] }, depth: 0 })

  const signedIn = async (role: 'resident' | 'admin') => {
    const username = `${role}-${stamp}`
    const doc = await payload.create({ collection: 'users', data: { username, password, name: role, role }, depth: 0 })
    undo.unshift(() => payload.delete({ collection: 'users', id: doc.id }))
    const { token } = await payload.login({ collection: 'users', data: { username, password } })
    return `JWT ${token}`
  }
  const context = async (design: 'gazette' | 'underground') => {
    const doc = await payload.create({ collection: 'contexts', data: { name: `${design} ${stamp}`, slug: `${design}-${stamp}`, design } })
    undo.unshift(() => payload.delete({ collection: 'contexts', id: doc.id }))
    return doc.id
  }
  const article = async (title: string, at: number, _status: 'published' | 'draft') => {
    const doc = await payload.create({
      collection: 'articles',
      data: { title: `${title} ${stamp}`, context: at, _status, nations: [{ name: nation.replace(/_/g, ' ') }] } as never,
      draft: _status === 'draft',
      depth: 0,
    })
    undo.unshift(() => payload.delete({ collection: 'articles', id: doc.id }))
    return doc.id
  }
  const [gazette, leaflets] = [await context('gazette'), await context('underground')]
  const official = await article('Communiqué', gazette, 'published')
  const draft = await article('Unsigned', gazette, 'draft')
  const other = await article('Leaflet', leaflets, 'published')
  const [admin, resident] = [await signedIn('admin'), await signedIn('resident')]

  const ask = async (authorization: string | null, body: object) => {
    const response = await POST(
      new Request('http://localhost/maps/diplomacy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
        body: JSON.stringify({ nation, stance: 'friendly', note: '', ...body }),
      }),
    )
    return response.status
  }
  const stands = async () => {
    const settings = await payload.findGlobal({ slug: 'azania-maps', depth: 0 })
    return relationsOf(settings.relations, await statementsOf(payload, settings.relations)).find((relation) => relation.nation === nation)
  }

  check((await ask(null, { statement: official })) === 401, 'a visitor may not set a statement')
  check((await ask(resident, { statement: official })) === 403, 'nor may a resident')
  check((await ask(admin, { statement: draft })) === 400, 'a draft is no statement')
  check((await ask(admin, { statement: other })) === 400, 'nor is another paper’s article')
  check((await ask(admin, { statement: 'x' })) === 400, 'nor is anything but an article')
  check((await stands())?.statement === null, 'and none of them was attached')
  check((await ask(admin, { statement: official })) === 200, 'a published article of the Gazette’s is')
  const linked = (await stands())?.statement
  check(linked?.id === official && linked.href.startsWith('/'), `and it is linked: ${linked?.href}`)
  check((await ask(admin, { note: 'By treaty.' })) === 200 && (await stands())?.statement?.id === official, 'saving a stance without one leaves it')

  const about = (await getArticlesAboutNation(nation)).map((each) => each.id)
  check(about.includes(official) && about.includes(other), 'a nation’s page lists what was published about it')
  check(!about.includes(draft), 'but no draft')

  await payload.update({ collection: 'articles', id: official, data: { _status: 'draft' }, depth: 0 })
  check((await stands())?.statement === null, 'one taken down is no longer linked')
  await payload.update({ collection: 'articles', id: official, data: { _status: 'published' }, depth: 0 })
  check((await ask(admin, { statement: null })) === 200 && (await stands())?.statement === null, 'and one can be taken off')
} catch (error) {
  console.error(error)
  failed = true
} finally {
  for (const step of undo) await step().catch((error) => console.error('Couldn’t clear up:', error))
}
process.exit(failed ? 1 : 0)
