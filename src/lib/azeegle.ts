import type { Design } from '@/contexts/designs'
import { spoken } from '@/maps/data'
import type { Article, Context } from '@/payload-types'

import { fromDatabase } from './database'
import { contextHref, designOf, getSiteTree, idsBelow } from './site'

/**
 * What Azeegle's front page shows of the nation (src/components/azeegle):
 * the latest of every paper, and the towns. Read as the page is made, at
 * most every half hour, and only the fields it prints: no article's text,
 * no town's claims. When they can't be read, the page fails rather than show
 * empty shelves (./database.ts).
 */

/** Everything a headline on the stand needs, and nothing it doesn't. */
export type Headline = Pick<
  Article,
  | 'id'
  | 'title'
  | 'slug'
  | 'context'
  | 'type'
  | 'excerpt'
  | 'publishedAt'
  | 'createdAt'
  | 'gazetteYear'
  | 'gazetteNumber'
  | 'withdrawnOn'
  | '_status'
>

export type Paper = {
  top: Context
  design: Design
  href: string
  /** Newest first. */
  headlines: Headline[]
}

/** The listed top-level contexts in their order, each with its latest articles, its sections' included. */
export async function getPapers(each = 3): Promise<Paper[]> {
  const tree = await getSiteTree()
  return Promise.all(
    tree.roots
      .filter((root) => root.listed !== false)
      .map(async (top) => ({
        top,
        design: designOf(top),
        href: contextHref(top),
        headlines: await latestIn(idsBelow(tree, top), each),
      })),
  )
}

/**
 * The first of the rebel papers, listed or not, for the one window on the
 * page that isn't watching. From the tree the papers are read from, so it
 * asks the database nothing more.
 */
export async function getRebels(): Promise<Context | null> {
  const { roots } = await getSiteTree()
  return roots.find((root) => designOf(root) === 'underground') ?? null
}

async function latestIn(contextIds: number[], limit: number): Promise<Headline[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'articles',
      where: { and: [{ _status: { equals: 'published' } }, { context: { in: contextIds } }] },
      select: {
        title: true,
        slug: true,
        context: true,
        type: true,
        excerpt: true,
        publishedAt: true,
        createdAt: true,
        gazetteYear: true,
        gazetteNumber: true,
        withdrawnOn: true,
        _status: true,
      },
      sort: '-publishedAt',
      limit,
      pagination: false,
      // The context with it: an article's address and its kicker are worked out from it.
      depth: 1,
    })
    return docs
  }, [])
}

export type FrontTown = {
  slug: string
  name: string
  residents: number
  /** Its home block, in the world's x and z. */
  home: { x: number; z: number } | null
}

/** Azania's towns where players live (not the quarries and other sites it holds), by name. */
export async function getFrontTowns(): Promise<FrontTown[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'towns',
      where: {
        and: [{ azanian: { equals: true } }, { present: { equals: true } }, { kind: { equals: 'town' } }],
      },
      select: { name: true, slug: true, home: true, residentCount: true },
      sort: 'name',
      pagination: false,
      depth: 0,
    })
    return docs.map((town) => ({
      slug: town.slug,
      name: spoken(town.name),
      residents: town.residentCount ?? 0,
      home: town.home?.x != null && town.home.z != null ? { x: town.home.x, z: town.home.z } : null,
    }))
  }, [])
}
