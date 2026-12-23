import { cache } from 'react'
import type { Where } from 'payload'

import { byNumber, inForce, type RegisterEntry } from '@/gazette/register'
import type { Article, Context } from '@/payload-types'

import { fromDatabase } from './database'
import { getSiteTree, idsBelow } from './site'

/**
 * What the Gazette's pages read (src/components/designs/gazette). Its lists
 * need little of an entry and all of them at once: the front its counts and
 * what is in force, the register its search. So the entries are read in one
 * light query, without their texts or anything they refer to, and sorted,
 * counted and searched in memory (src/gazette/register.ts); a few hundred
 * are nothing. The texts shown are then read for those few alone.
 */

const PUBLISHED: Where = { _status: { equals: 'published' } }

const LISTED = {
  title: true,
  slug: true,
  type: true,
  style: true,
  context: true,
  pinned: true,
  publishedAt: true,
  createdAt: true,
  gazetteYear: true,
  gazetteNumber: true,
  withdrawnOn: true,
  _status: true,
} as const

const idOf = (value: number | { id: number }): number => (typeof value === 'number' ? value : value.id)

/** Every published entry of a context and everything below it, as the register runs, each with its context. */
export const getRegister = cache(async (context: Context): Promise<RegisterEntry[]> => {
  const tree = await getSiteTree()
  const ids = idsBelow(tree, context)
  const docs = await fromDatabase(async (payload) => {
    const result = await payload.find({
      collection: 'articles',
      where: { and: [PUBLISHED, { context: { in: ids.length ? ids : [-1] } }] },
      select: LISTED,
      pagination: false,
      depth: 0,
    })
    return result.docs as RegisterEntry[]
  }, [])
  return docs
    .map((doc) => ({ ...doc, context: tree.byId.get(idOf(doc.context)) ?? doc.context }))
    .sort(byNumber)
})

/** Entries in full, in the order asked for. */
export async function getEntries(ids: number[]): Promise<Article[]> {
  if (ids.length === 0) return []
  const docs = await fromDatabase(async (payload) => {
    const result = await payload.find({
      collection: 'articles',
      where: { and: [PUBLISHED, { id: { in: ids } }] },
      pagination: false,
      depth: 2,
    })
    return result.docs
  }, [])
  return ids.flatMap((id) => docs.find((doc) => doc.id === id) ?? [])
}

/** What the front page of the Gazette, and an office's page, are made of. */
export type FrontRecord = {
  /** Every entry, as the register runs. */
  entries: RegisterEntry[]
  /** The newest, in full; null while there are none. */
  lead: Article | null
  /** The rest in full, while they are few enough to be printed; otherwise they are listed. */
  briefs: Article[]
  /** Decrees in force beside the lead. */
  inForce: RegisterEntry[]
  /** What is kept on the front (pinned) that isn't a decree in force: documents of state. */
  kept: RegisterEntry[]
}

/** Up to this many entries are all printed on the front; from the next on, the earlier ones are listed. */
const PRINTED = 3

/** How many earlier entries a front lists before it leaves the rest to the register. */
export const FRONT_LIST = 8

export async function getFrontRecord(context: Context, { full = true }: { full?: boolean } = {}): Promise<FrontRecord> {
  const entries = await getRegister(context)
  const printed = !full ? [] : entries.length <= PRINTED ? entries : entries.slice(0, 1)
  const [lead = null, ...briefs] = await getEntries(printed.map((entry) => entry.id))
  const others = entries.filter((entry) => entry.id !== lead?.id)
  const standing = inForce(others)
  return {
    entries,
    lead,
    briefs,
    inForce: standing,
    kept: others.filter((entry) => entry.pinned && !standing.includes(entry)),
  }
}

/**
 * The entry a reader finds under this one: the one before it in the
 * register, or for the first there ever was, the one after it. Two entries
 * are read, not the register: every entry's page asks.
 */
export async function getNeighbour(top: Context, article: Article): Promise<RegisterEntry | null> {
  const { gazetteYear: year, gazetteNumber: number } = article
  if (year == null || number == null) return null
  const tree = await getSiteTree()
  const beside = (than: 'less_than' | 'greater_than', sort: '-' | ''): Promise<RegisterEntry | null> =>
    fromDatabase(async (payload) => {
      const { docs } = await payload.find({
        collection: 'articles',
        where: {
          and: [
            PUBLISHED,
            { context: { in: idsBelow(tree, top) } },
            {
              or: [
                { gazetteYear: { [than]: year } },
                { and: [{ gazetteYear: { equals: year } }, { gazetteNumber: { [than]: number } }] },
              ],
            },
          ],
        },
        select: LISTED,
        sort: [`${sort}gazetteYear`, `${sort}gazetteNumber`],
        limit: 1,
        pagination: false,
        depth: 0,
      })
      const doc = docs[0] as RegisterEntry | undefined
      return doc ? { ...doc, context: tree.byId.get(idOf(doc.context)) ?? doc.context } : null
    }, null)
  return (await beside('less_than', '-')) ?? (await beside('greater_than', ''))
}

