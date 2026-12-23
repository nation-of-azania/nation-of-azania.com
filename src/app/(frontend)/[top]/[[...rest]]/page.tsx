import type { Metadata, Viewport } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'

import { DESIGN_VIEWS } from '@/components/designs'
import { cardImageFor, themeColorOf } from '@/components/og'
import { articleHref, kickerOf, resolveByline, typeLabel } from '@/components/site/format'
import { getFrontRecord, getNeighbour } from '@/lib/gazette'
import { gistOf } from '@/components/underground/words'
import { frontLength, isDesign } from '@/contexts/designs'
import {
  getArticleBySlug,
  getLatestArticles,
  getPageBySlug,
  getPinnedArticles,
  getPublishedSlugs,
  getViewer,
} from '@/lib/queries'
import { getLastChange, getSanctionLists } from '@/lib/sanctions'
import {
  articleStyle,
  contextHref,
  contextStyle,
  designOf,
  getPageLinks,
  getSiteTree,
  idsBelow,
  listHref,
  resolveRoute,
  type Route,
} from '@/lib/site'

import { feedsOf, website } from '../metadata'

/**
 * Every public page below a top-level context, at any depth: its front page,
 * its articles, its sub-contexts and their standing pages (see resolveRoute
 * in src/lib/site.ts). The context's design renders it.
 *
 * All of them are kept in the cache, the ones made since the last deploy
 * too, from their first visit on: an article costs one rendering, not one
 * per reader, and has a copy to fall back on when the database fails. That
 * holds only while nothing here reads the request (its query, its headers,
 * its cookies): one address that does takes the whole route out of the
 * cache, at the build and without a word. So the archive, whose filters are
 * in the query, is a page of its own (../articles/page.tsx). An address with
 * nothing at it is kept as well, as a 404, until something is published
 * (src/hooks/refreshSite.ts) or half an hour is up.
 */

export const revalidate = 1800

type Params = { top: string; rest?: string[] }
type Props = { params: Promise<Params> }

export async function generateStaticParams(): Promise<Params[]> {
  const tree = await getSiteTree()
  const segmentsOf = (id: number) => tree.pathOf(id).split('/').filter(Boolean)
  const params: Params[] = []
  for (const context of tree.byId.values()) {
    const [top, ...rest] = segmentsOf(context.id)
    params.push({ top, rest })
  }
  const { articles, pages } = await getPublishedSlugs()
  for (const { context, slug } of articles) {
    const [top] = segmentsOf(context)
    if (top) params.push({ top, rest: ['articles', slug] })
  }
  for (const { context, slug } of pages) {
    const [top, ...rest] = segmentsOf(context)
    if (top) params.push({ top, rest: [...rest, slug] })
  }
  return params
}

/** The route and its document (article or page), shared by the metadata and the page. */
const load = cache(async (top: string, path: string) => {
  const route = await resolveRoute(top, path ? path.split('/') : [])
  if (!route) return null
  const viewer = await getViewer()
  const tree = await getSiteTree()
  if (route.kind === 'article') {
    const article = await getArticleBySlug(idsBelow(tree, route.top), route.slug, viewer)
    return article ? { route, article, viewer } : null
  }
  if (route.kind === 'page') {
    const page = await getPageBySlug(route.context.id, route.slug, viewer)
    if (page) return { route, page, viewer }
    // Articles once lived at /times/<slug>; send old links to their new home.
    if (route.context.id === route.top.id) {
      const article = await getArticleBySlug(idsBelow(tree, route.top), route.slug)
      if (article) permanentRedirect(articleHref(article))
    }
    return null
  }
  return { route, viewer }
})

const pathOf = (rest?: string[]) => (rest ?? []).map(decodeURIComponent).join('/')

/**
 * The page's metadata, with what a chat client unfurls a pasted link into:
 * the publication as the site name, the title and summary, and the page's
 * own card from /og/<path> (versioned by `updatedAt`, so the long-cached
 * picture turns over with the page). An article is an `article` to Open
 * Graph, with its date and byline; everything else a `website`. Every page
 * also names the feeds a reader can follow it through (`feedsOf`).
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { top, rest } = await params
  const loaded = await load(top, pathOf(rest))
  if (!loaded) return { title: 'Not found' }
  const { route } = loaded
  const siteName = route.top.name

  if ('article' in loaded && loaded.article && route.kind === 'article') {
    const article = loaded.article
    const path = `/${route.top.slug}/articles/${route.slug}`
    const description = gistOf(article) ?? undefined
    const byline = resolveByline(article)
    const { section } = kickerOf(article)
    const image = { ...cardImageFor(path, article.updatedAt), alt: `${article.title} · ${siteName}` }
    const context = article.context
    const chain = (await getSiteTree()).ancestors(typeof context === 'number' ? context : context.id)
    return {
      title: article.title,
      description,
      authors: byline ? [{ name: byline.name }] : undefined,
      alternates: feedsOf(chain.length ? chain : [route.top]),
      openGraph: {
        type: 'article',
        siteName,
        title: article.title,
        description,
        url: path,
        images: [image],
        publishedTime: article.publishedAt ?? article.createdAt,
        modifiedTime: article.updatedAt,
        authors: byline ? [byline.name] : undefined,
        section: section?.name ?? siteName,
        tags: [typeLabel(article)],
      },
      twitter: { card: 'summary_large_image', title: article.title, description, images: [image.url] },
    }
  }

  if ('page' in loaded && loaded.page && route.kind === 'page') {
    return {
      ...website({
        title: loaded.page.title,
        description: undefined,
        path: `${contextHref(route.context)}/${route.slug}`,
        updatedAt: loaded.page.updatedAt,
        siteName,
      }),
      alternates: feedsOf(route.chain),
    }
  }
  return {
    ...titleOf(route),
    alternates: feedsOf(route.kind === 'section' ? route.chain : [route.top]),
  }
}

function titleOf(route: Route): Metadata {
  const siteName = route.top.name
  switch (route.kind) {
    case 'home':
      return website({
        title: { absolute: route.top.name },
        description: route.top.tagline ?? undefined,
        path: contextHref(route.top),
        updatedAt: route.top.updatedAt,
        siteName,
      })
    case 'section':
      return website({
        title: route.context.label ?? route.context.name,
        name: route.context.name,
        description: route.context.tagline ?? undefined,
        path: contextHref(route.context),
        updatedAt: route.context.updatedAt,
        siteName,
      })
    default:
      return {}
  }
}

/** The colour a chat client paints beside the embed: the design's, or the style's where one is worn. */
export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { top, rest } = await params
  const loaded = await load(top, pathOf(rest))
  if (!loaded) return {}
  const { route } = loaded
  const tree = await getSiteTree()
  const style =
    'article' in loaded && loaded.article
      ? articleStyle(tree, loaded.article)
      : route.kind === 'section' || route.kind === 'page'
        ? contextStyle(tree, route.context)
        : contextStyle(tree, route.top)
  return { themeColor: themeColorOf(designOf(route.top), style) }
}

export default async function ContextRoute({ params }: Props) {
  const { top, rest } = await params
  const loaded = await load(top, pathOf(rest))
  if (!loaded) notFound()

  const { route, viewer } = loaded
  const tree = await getSiteTree()
  const design = designOf(route.top)
  const views = DESIGN_VIEWS[design]
  const draft = Boolean(viewer)

  if ('article' in loaded && loaded.article) {
    const context = loaded.article.context
    const chain = tree.ancestors(typeof context === 'number' ? context : context.id)
    return (
      <views.Article
        article={loaded.article}
        chain={chain}
        style={articleStyle(tree, loaded.article)}
        draft={draft}
        neighbour={design === 'gazette' ? await getNeighbour(route.top, loaded.article) : null}
      />
    )
  }
  if ('page' in loaded && loaded.page && route.kind === 'page') {
    return <views.Page page={loaded.page} chain={route.chain} draft={draft} />
  }

  switch (route.kind) {
    case 'home': {
      const ids = idsBelow(tree, route.top)
      // The Gazette reads its register instead of the newest few (src/lib/gazette.ts).
      const record = design === 'gazette' ? await getFrontRecord(route.top) : undefined
      const [pinned, latest, pages, lists] = await Promise.all([
        record ? [] : getPinnedArticles(ids, 4),
        record ? [] : getLatestArticles(ids, isDesign(design) ? frontLength(design) : 9),
        getPageLinks(route.top),
        getSanctionLists(ids),
      ])
      const sections = tree.childrenOf(route.top.id).filter((child) => child.listed !== false)
      const sanctions = await Promise.all(
        lists.map(async (list) => ({
          name: list.name,
          description: list.description,
          href: listHref(route.top, list.slug),
          players: list.players.length,
          changedAt: await getLastChange(list),
        })),
      )
      return (
        <views.Home
          top={route.top}
          sections={sections}
          pages={pages}
          pinned={pinned}
          latest={latest}
          sanctions={sanctions}
          record={record}
        />
      )
    }
    case 'section': {
      const ids = idsBelow(tree, route.context)
      const record = design === 'gazette' ? await getFrontRecord(route.context, { full: false }) : undefined
      const [pinned, latest, pages] = await Promise.all([
        record ? [] : getPinnedArticles(ids, 4),
        record ? [] : getLatestArticles(ids, 12),
        getPageLinks(route.context),
      ])
      const subContexts = tree
        .childrenOf(route.context.id)
        .filter((child) => child.listed !== false)
      return (
        <views.Section
          context={route.context}
          chain={route.chain}
          style={contextStyle(tree, route.context)}
          subContexts={subContexts}
          pages={pages}
          pinned={pinned}
          latest={latest}
          record={record}
        />
      )
    }
    default:
      notFound()
  }
}
