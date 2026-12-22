import type { Metadata } from 'next'

import { cardImageFor } from '@/components/og'
import { feedHref, feedTitle, SITE_FEED_HREF, SITE_FEED_TITLE } from '@/lib/site'
import type { Context } from '@/payload-types'

/** What the pages under a top-level context say of themselves in their head: [[...rest]]/page.tsx and articles/page.tsx. */

/**
 * The feeds a page is covered by, most specific first (a reader or a
 * browser extension offers them in this order): the context the page is
 * in, the paper above it when that is a different one, and the nation's
 * own (src/lib/feed.ts).
 */
export function feedsOf(chain: Context[]): Metadata['alternates'] {
  const top = chain[0]
  const context = chain[chain.length - 1]
  const feeds = [
    ...(context && top ? [{ url: feedHref(context), title: feedTitle(context, top) }] : []),
    ...(context && top && context.id !== top.id ? [{ url: feedHref(top), title: top.name }] : []),
    { url: SITE_FEED_HREF, title: SITE_FEED_TITLE },
  ]
  return { types: { 'application/rss+xml': feeds } }
}

/**
 * `website` metadata for a place in a publication: the document title (with
 * the site's template unless `absolute`), the name an embed shows under
 * the publication's (`name`, which defaults to the title), the summary,
 * the canonical path and its card.
 */
export function website({
  title,
  name = typeof title === 'string' ? title : title.absolute,
  description,
  path,
  updatedAt,
  siteName,
}: {
  title: string | { absolute: string }
  name?: string
  description: string | undefined
  path: string
  updatedAt: string | null | undefined
  siteName: string
}): Metadata {
  const image = { ...cardImageFor(path, updatedAt), alt: name === siteName ? name : `${name} · ${siteName}` }
  return {
    title,
    description,
    openGraph: { type: 'website', siteName, title: name, description, url: path, images: [image] },
    twitter: { card: 'summary_large_image', title: name, description, images: [image.url] },
  }
}
