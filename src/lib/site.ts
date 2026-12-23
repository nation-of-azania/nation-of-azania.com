import { cache } from 'react'

import { isDesign, isForeignDesign, type Design } from '@/contexts/designs'
import { styleOfArticle, styleOfChain, type StyleId } from '@/contexts/styles'
import { buildTree, type ContextTree } from '@/contexts/tree'
import type { Article, Context, Media } from '@/payload-types'

import { fromDatabase } from './database'
import { isOpenBranch } from './press'

/**
 * The site's shape, read from the context tree. Every public URL starts with
 * a top-level context, whose design dresses everything below it:
 *
 *   /<top>                        the context's front page
 *   /<top>/articles               its archive (?type=… filters, ?page=…, and in the Gazette ?q=…)
 *   /<top>/articles/<slug>        an article anywhere below <top>
 *   /<top>/<sub>/<sub>/…          a sub-context, as deep as the tree goes
 *   /<context path>/<slug>        a standing page in that context
 *
 * Contexts are few, so the whole tree is loaded once per render (React
 * `cache`) and walked in memory. When it can't be read, the page fails
 * rather than take the site for empty (./database.ts).
 */

export type SiteTree = ContextTree<Context>

export const getSiteTree = cache(async (): Promise<SiteTree> => {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'contexts',
      pagination: false,
      depth: 1,
      joins: false,
      sort: 'order',
    })
    return buildTree(docs)
  }, buildTree<Context>([]))
})

/** The design a context is dressed in: its top-level context's. */
export const designOf = (context: Pick<Context, 'design'>): Design =>
  isDesign(context.design) ? context.design : 'gazette'

export const contextHref = (context: Pick<Context, 'path'>): string => context.path || '/'

/**
 * A context's RSS feed, covering its articles and everything below it:
 * /gov/feed.xml, /times/girlietea/feed.xml. The site-wide feed is /feed.xml.
 * Both are rewritten to the feed route (src/app/(frontend)/feeds) in
 * next.config.ts, since a route can't sit beside the catch-all page.
 */
export const feedHref = (context: Pick<Context, 'path'>): string => `${context.path || ''}/feed.xml`

export const SITE_FEED_HREF = '/feed.xml'

export const SITE_FEED_TITLE = 'The Nation of Azania'

/** What a feed is called in a reader: the paper's name, or "GirlieTea · The Azanian Times" for a context within one. */
export const feedTitle = (context: Pick<Context, 'id' | 'name'>, top: Pick<Context, 'id' | 'name'>): string =>
  context.id === top.id ? top.name : `${context.name} · ${top.name}`

/**
 * The top-level context's archive, optionally filtered by type or, in the
 * Gazette, by what a reader searched for; page 1 keeps a clean URL. The archive is rendered for every request, a prefetch too, so
 * link to it with the site's own `Link` (src/components/site/Link.tsx),
 * which asks for it only when a reader follows the link.
 */
export const archiveHref = (
  top: Pick<Context, 'slug'>,
  type?: string | null,
  page = 1,
  search?: string | null,
): string => {
  const query = new URLSearchParams()
  if (search) query.set('q', search)
  if (type) query.set('type', type)
  if (page > 1) query.set('page', String(page))
  const string = query.toString()
  return `/${top.slug}/articles${string ? `?${string}` : ''}`
}

/** The top-level context above (or at) a context. */
export const topOf = (tree: SiteTree, context: Context): Context =>
  tree.ancestors(context.id)[0] ?? context

/**
 * The emblem shown at the end of a chain: the context's own upload, else the
 * nearest ancestor's. Only populated images count (the tree is loaded at
 * depth 1, so emblems arrive as Media); media also accepts models and audio.
 */
export function emblemOf(chain: Pick<Context, 'emblem'>[]): Media | null {
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const emblem = chain[index].emblem
    if (emblem && typeof emblem === 'object' && (emblem.mimeType ?? 'image/').startsWith('image/')) {
      return emblem
    }
  }
  return null
}

/** The style a context wears, its own or inherited; null for its design's plain look. */
export const contextStyle = (tree: SiteTree, context: Pick<Context, 'id'>): StyleId | null =>
  styleOfChain(tree.ancestors(context.id), tree.designOf(context.id))

/**
 * The style an article wears, on its own page and wherever it is listed: its
 * context's, unless the article is set to Plain (src/contexts/styles.ts).
 */
export function articleStyle(
  tree: SiteTree,
  article: Pick<Article, 'style' | 'context'>,
): StyleId | null {
  const contextId = typeof article.context === 'number' ? article.context : article.context?.id
  if (contextId == null) return null
  return styleOfArticle(article, tree.ancestors(contextId), tree.designOf(contextId))
}

/**
 * `articleStyle` for a card deep in a listing, which has the article but
 * not the tree: the tree is cached per render, so this costs nothing after
 * the first call. Cards are server components, so pages stay static.
 */
export const getArticleStyle = async (
  article: Pick<Article, 'style' | 'context'>,
): Promise<StyleId | null> => articleStyle(await getSiteTree(), article)

/** Ids of the context and everything below it: what its listings show. */
export const idsBelow = (tree: SiteTree, context: Context): number[] =>
  tree.descendants(context.id).map((record) => record.id)

export type NavLink = {
  href: string
  label: string
}

/** What a design's chrome needs to link around. */
export type SiteNav = {
  /** The top-level context the visitor is in. */
  top: Context
  /** Its listed sub-contexts, in order. */
  sections: NavLink[]
  /** Its standing pages (About, …). */
  pages: NavLink[]
  /** Its public sanction lists, in the Gazette; none in a design that keeps none. */
  lists: NavLink[]
  /** The other listed top-level contexts, for crossing over. */
  elsewhere: (NavLink & { design: Design })[]
}

/** The listed sub-contexts of a context, as links. */
export const sectionsOf = (tree: SiteTree, context: Context): NavLink[] =>
  tree
    .childrenOf(context.id)
    .filter((child) => child.listed !== false)
    .map((child) => ({ href: contextHref(child), label: child.name }))

export const getSiteNav = cache(async (top: Context): Promise<SiteNav> => {
  const tree = await getSiteTree()
  return {
    top,
    sections: sectionsOf(tree, top),
    pages: await getPageLinks(top),
    lists: designOf(top) === 'gazette' ? await getListLinks(top, idsBelow(tree, top)) : [],
    elsewhere: tree.roots
      .filter((root) => root.id !== top.id && root.listed !== false)
      .map((root) => ({ href: contextHref(root), label: root.name, design: designOf(root) })),
  }
})

/** Published standing pages directly in a context, as links. */
export async function getPageLinks(context: Context): Promise<NavLink[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'pages',
      where: {
        and: [{ _status: { equals: 'published' } }, { context: { equals: context.id } }],
      },
      select: { title: true, slug: true },
      sort: 'title',
      pagination: false,
      depth: 0,
    })
    return docs.map((page) => ({ href: `${contextHref(context)}/${page.slug}`, label: page.title }))
  }, [])
}

/** A sanction list's page, under the top-level context its own context lies in. */
export const listHref = (top: Pick<Context, 'slug'>, slug: string): string =>
  `/${top.slug}/sanctions/${encodeURIComponent(slug)}`

/** The public sanction lists of these contexts, as links; read in full by src/lib/sanctions.ts. */
async function getListLinks(top: Context, contextIds: number[]): Promise<NavLink[]> {
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'lists',
      where: {
        and: [
          { kind: { equals: 'sanctions' } },
          { visibility: { equals: 'public' } },
          { context: { in: contextIds } },
        ],
      },
      select: { name: true, slug: true },
      sort: 'name',
      pagination: false,
      depth: 0,
      overrideAccess: false,
    })
    return docs.map((list) => ({ href: listHref(top, list.slug ?? String(list.id)), label: list.name }))
  }, [])
}

/** What a URL under a top-level context points to, before anything is fetched. */
export type Route =
  | { kind: 'home'; top: Context }
  | { kind: 'archive'; top: Context }
  | { kind: 'article'; top: Context; slug: string }
  | { kind: 'section'; top: Context; context: Context; chain: Context[] }
  /** A standing page — or, directly under the top, an article's old short URL. */
  | { kind: 'page'; top: Context; context: Context; chain: Context[]; slug: string }

/**
 * Resolves /<top>/<…rest> against the context tree; null when nothing can
 * live there, or when it's a branch of Azeegle News with nothing published in
 * it: its context is there, for the drafts, but it isn't open yet.
 */
export async function resolveRoute(topSlug: string, rest: string[] = []): Promise<Route | null> {
  const route = await routeTo(topSlug, rest)
  if (!route || !('chain' in route) || route.chain.length < 2 || !isForeignDesign(designOf(route.top))) return route
  return (await isOpenBranch(route.chain[1].id)) ? route : null
}

async function routeTo(topSlug: string, rest: string[] = []): Promise<Route | null> {
  const tree = await getSiteTree()
  const top = tree.roots.find((root) => root.slug === topSlug)
  if (!top) return null
  if (rest.length === 0) return { kind: 'home', top }
  if (rest[0] === 'articles') {
    if (rest.length === 1) return { kind: 'archive', top }
    if (rest.length === 2) return { kind: 'article', top, slug: rest[1] }
    return null
  }

  let context = top
  for (const [index, segment] of rest.entries()) {
    const child = tree.childrenOf(context.id).find((candidate) => candidate.slug === segment)
    if (child) {
      context = child
      continue
    }
    if (index !== rest.length - 1) return null
    return { kind: 'page', top, context, chain: tree.ancestors(context.id), slug: segment }
  }
  return { kind: 'section', top, context, chain: tree.ancestors(context.id) }
}
