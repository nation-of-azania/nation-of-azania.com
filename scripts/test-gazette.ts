/**
 * The Azania Gazette's record (src/gazette), and the numbers its entries are
 * given (src/collections/Articles.ts → numberEntry): how an entry stands and
 * what the line over its title says, how the register is ordered and
 * searched, which paragraphs of a decree carry a number and how much of a
 * text the front prints. Then the numbers themselves, on articles written,
 * published, taken down, redated and moved. Runs on the seeded development
 * database (`pnpm seed` first), in SQLite only, and takes away what it adds.
 *
 *   pnpm test:gazette
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { digestOf, linksIn, piecesOf, type Node } from '../src/gazette/body'
import { setNumber } from '../src/gazette/figures'
import { numberOf, shortForm, standingOf } from '../src/gazette/record'
import { byNumber, byYear, countTypes, findEntries, inForce, standingWords, type RegisterEntry } from '../src/gazette/register'
import { counted, listed, people, shortListName } from '../src/gazette/words'
import type { Article } from '../src/payload-types'

if (process.env.DATABASE_ADAPTER === 'postgres' || process.env.VERCEL) throw new Error('Only on the development database.')

// Until it has run to its end: one cut short is no pass.
process.exitCode = 1

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}
const same = (is: unknown, should: unknown, what: string): void => {
  const [a, b] = [JSON.stringify(is), JSON.stringify(should)]
  check(a === b, a === b ? what : `${what}: ${a}, not ${b}`)
}

// How an entry stands.

const entry = (id: number, more: Partial<RegisterEntry> = {}): RegisterEntry => ({
  id,
  title: `Entry ${id}`,
  slug: `entry-${id}`,
  type: 'dispatch',
  context: 1,
  publishedAt: '2026-05-01T12:00:00.000Z',
  createdAt: '2026-05-01T12:00:00.000Z',
  gazetteYear: 2026,
  gazetteNumber: id,
  _status: 'published',
  ...more,
})
const noon = Date.parse('2026-06-10T00:30:00.000Z')
same(standingOf(entry(1)), 'on-record', 'a dispatch is on the record')
same(standingOf(entry(1, { type: 'decree' }), noon), 'in-force', 'a decree is in force')
same(standingOf(entry(1, { type: 'decree', withdrawnOn: '2026-06-10T12:00:00.000Z' }), noon), 'withdrawn', 'withdrawn from the start of the day named')
same(standingOf(entry(1, { type: 'decree', withdrawnOn: '2026-06-11T12:00:00.000Z' }), noon), 'in-force', 'and in force until then')
same(standingOf(entry(1, { withdrawnOn: '2020-01-01T12:00:00.000Z' })), 'on-record', 'only a decree can be withdrawn')
same(standingOf(entry(1, { type: 'decree', _status: 'draft', gazetteYear: null, gazetteNumber: null })), 'draft', 'one never published is a draft')
same(standingOf(entry(1, { type: 'decree', _status: 'draft' })), 'in-force', 'a draft of changes to one published stands as that does')
same(standingWords(entry(1, { type: 'decree' })), { words: 'In force since', at: '2026-05-01T12:00:00.000Z' }, 'the line over a decree in force')
same(standingWords(entry(1)), { words: null, at: '2026-05-01T12:00:00.000Z' }, 'and over a dispatch, its date alone')
same(numberOf({ gazetteYear: 2026, gazetteNumber: null }), null, 'half a number is none')
same(shortForm({ year: 2026, number: 2 }), '2026/2', 'the short form')
same([1, 12, 128].map((number) => setNumber(number).narrow), [false, true, true], 'one figure is set wide, more of them narrow')

// The register.

const offices: Record<number, string> = { 1: 'Government', 2: 'GirlieTown' }
const register = [
  entry(1, { title: 'GirlieTown Takes Its Place', context: 2 }),
  entry(2, { title: 'On the Founding of Azania', type: 'decree', pinned: true }),
  entry(12, { title: 'Résumé of the Works', type: 'notice' }),
  entry(3, { title: 'Withdrawn', type: 'decree', withdrawnOn: '2026-05-02T12:00:00.000Z' }),
  entry(4, { title: 'The Roads', type: 'decree' }),
  entry(5, { id: 50, title: 'Resolution 7 of the Friends', gazetteYear: 2025 }),
].sort(byNumber)
const numbers = (entries: RegisterEntry[]) => entries.map((each) => shortForm(numberOf(each)!)).join(' ')
const find = (query: string) => numbers(findEntries(register, query, (each) => offices[each.context as number]))
same(numbers(register), '2026/12 2026/4 2026/3 2026/2 2026/1 2025/5', 'the newest year first, and in it the highest number')
same(byYear(register).map(({ year, entries }) => [year, entries.length]), [[2026, 5], [2025, 1]], 'under their years')
same(countTypes(register, ['dispatch', 'decree', 'statement', 'notice'] as const).map(({ type, count }) => `${type} ${count}`), ['dispatch 2', 'decree 3', 'notice 1'], 'a type without entries isn’t offered')
same(numbers(inForce(register)), '2026/2 2026/4', 'in force: the pinned first, none withdrawn')
same(find('2026/2'), '2026/2', 'found by the short form')
same(find('Azania Gazette 2026/2, para. 3'), '2026/2', 'and by a whole citation')
same(find('no. 12'), '2026/12', 'by the number')
same(find('2025'), '2025/5', 'by the year')
same(find('2019'), '', 'a year without entries finds none')
same(find('7'), '2025/5', 'a figure no entry has, in a title')
same(find('  founding AZANIA '), '2026/2', 'by words, in any case')
same(find('resume'), '2026/12', 'whatever the accents')
same(find('girlietown'), '2026/1', 'by the office')
same(find('founding roads'), '', 'every word has to be there')
same(find(''), numbers(register), 'and nothing asked is everything')

// An entry's text.

const text = (words: string): Node => ({ type: 'text', text: words })
const p = (...children: (string | Node)[]): Node => ({ type: 'paragraph', children: children.map((child) => (typeof child === 'string' ? text(child) : child)) })
const block = (blockType: string, fields = {}): Node => ({ type: 'block', fields: { blockType, ...fields } })
const link = (url: string): Node => ({ type: 'link', fields: { url }, children: [text('there')] })
const content = (...children: Node[]) => ({ root: { type: 'root', children } }) as unknown as Article['content']
const decree = content(
  p('One.'),
  p(''),
  { type: 'heading', tag: 'h2', children: [text('Of the rest')] },
  p('Two:'),
  { type: 'list', children: [text('a point')] },
  block('callout'),
  p('Three.'),
  block('sanctions'),
  block('gallery', { columns: '3', items: [1, 2, 3] }),
  block('sanctions'),
)
same(
  piecesOf(decree, true).map((piece) => ('number' in piece ? `${piece.kind} ${piece.number}` : piece.kind)),
  ['paragraph 1', 'text', 'paragraph 2', 'callout', 'paragraph 3', 'sanctions 1', 'wide', 'sanctions 2'],
  'a decree’s paragraphs and schedules are numbered, its notes, headings and blank lines not',
)
same(piecesOf(decree, false).filter((piece) => piece.kind === 'paragraph').length, 0, 'nothing else’s are')
same(piecesOf(decree, true).flatMap((piece) => (piece.kind === 'paragraph' ? [piece.nodes.length] : [])), [1, 2, 1], 'points stay with their paragraph')
same(piecesOf(null, true), [], 'an entry without a text has no pieces')
const digest = digestOf(decree, true)
same([digest.paragraphs.length, digest.of, digest.schedules, digest.whole], [3, 3, 2, true], 'the front prints a short decree whole')
const long = digestOf(content(...Array.from({ length: 20 }, (_, index) => p(`${index} ${'word '.repeat(60)}`))), true)
check(long.paragraphs.length > 1 && long.paragraphs.length < 8 && long.of === 20 && !long.whole, `and the start of a long one (${long.paragraphs.length} of 20)`)
same(digestOf(content(p('word '.repeat(2000))), false).paragraphs.length, 0, 'but no paragraph as long as a page')
same(linksIn([p(link('/a'), link('/b')), p(link('/a'))]).length, 2, 'each address is referred to once')

same([counted(1, 'schedule'), counted(2, 'schedule'), counted(13, 'schedule')], ['one schedule', 'two schedules', '13 schedules'], 'figures in words')
same([people(1), people(1050)], ['1 person', '1,050 people'], 'people counted')
same([listed(['a']), listed(['a', 'b', 'c'])], ['a', 'a, b and c'], 'names in a row')
same(shortListName('Sample List of Azania'), 'Sample List', 'a list’s short name')

// The numbers, in the database.

const payload = await getPayload({ config })
const stamp = Date.now().toString(36)
const undo: (() => Promise<unknown>)[] = []
try {
  const context = async (design: 'gazette' | 'times') => {
    const doc = await payload.create({ collection: 'contexts', data: { name: `${design} ${stamp}`, slug: `${design}-${stamp}`, design } })
    undo.unshift(() => payload.delete({ collection: 'contexts', id: doc.id }))
    return doc.id
  }
  const [gazette, times] = [await context('gazette'), await context('times')]
  let written = 0
  const write = async (at: number, _status: 'published' | 'draft', day: string, more: object = {}) => {
    const doc = await payload.create({
      collection: 'articles',
      data: { title: `Entry ${(written += 1)} ${stamp}`, context: at, _status, publishedAt: day, ...more } as never,
      draft: _status === 'draft',
      depth: 0,
    })
    undo.unshift(() => payload.delete({ collection: 'articles', id: doc.id }))
    return doc.id
  }
  const change = (id: number, data: object, draft = false) => payload.update({ collection: 'articles', id, data, draft, depth: 0 })
  const numberNow = async (id: number, draft = false) => {
    const number = numberOf(await payload.findByID({ collection: 'articles', id, draft, depth: 0 }))
    return number ? shortForm(number) : null
  }
  // A year nothing else is entered in.
  const first = await write(gazette, 'published', '1901-03-01T12:00:00.000Z')
  const draft = await write(gazette, 'draft', '1901-01-01T12:00:00.000Z')
  const second = await write(gazette, 'published', '1901-02-01T12:00:00.000Z', { gazetteYear: 1999, gazetteNumber: 99 })
  const story = await write(times, 'published', '1901-02-01T12:00:00.000Z')
  same([await numberNow(first), await numberNow(second)], ['1901/1', '1901/2'], 'numbered as they are published, not by their dates, and not by hand')
  same([await numberNow(draft, true), await numberNow(story)], [null, null], 'a draft has no number, nor has another paper’s story')

  await change(first, { _status: 'draft' })
  const third = await write(gazette, 'published', '1901-04-01T12:00:00.000Z')
  await change(first, { _status: 'published' })
  same([await numberNow(first), await numberNow(third)], ['1901/1', '1901/3'], 'one taken down keeps its number, and gets it back')
  await change(second, { publishedAt: '1902-01-01T12:00:00.000Z', title: `Redated ${stamp}` })
  same(await numberNow(second), '1901/2', 'as does one given another date')
  await change(third, { title: `Being changed ${stamp}` }, true)
  same([await numberNow(third), await numberNow(third, true)], ['1901/3', '1901/3'], 'and one with a draft of changes')
  await change(draft, { _status: 'published' })
  same(await numberNow(draft), '1901/4', 'a draft is numbered when it is published')
  await payload.delete({ collection: 'articles', id: third })
  undo.shift()
  same(await numberNow(await write(gazette, 'published', '1902-05-01T12:00:00.000Z')), '1902/1', 'every year begins at 1')
} catch (error) {
  console.error(error)
  failed = true
} finally {
  for (const step of undo) await step().catch((error) => console.error('Couldn’t clear up:', error instanceof Error ? error.message : error))
}
process.exit(failed ? 1 : 0)
