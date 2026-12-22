import type { Metadata, Viewport } from 'next'
import { notFound } from 'next/navigation'

import { DESIGN_VIEWS } from '@/components/designs'
import { themeColorOf } from '@/components/og'
import { isDesign, typesOf, type ArticleType } from '@/contexts/designs'
import { getArticlesPage, getTypesInUse } from '@/lib/queries'
import { archiveHref, contextStyle, designOf, getSiteTree, idsBelow } from '@/lib/site'

import { feedsOf, website } from '../metadata'

/**
 * /<top>/articles: a paper's archive, by type (?type=…) and by page
 * (?page=…). Its answer depends on the query, so it is rendered for every
 * visit; it has a page of its own so that the rest of the paper needn't be
 * (../[[...rest]]/page.tsx).
 */

type Props = {
  // Next 16: params and searchParams are Promises and must be awaited.
  params: Promise<{ top: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

const topAt = async ({ params }: Pick<Props, 'params'>) => {
  const { top: slug } = await params
  const tree = await getSiteTree()
  return { tree, top: tree.roots.find((root) => root.slug === slug) ?? null }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { top } = await topAt(props)
  if (!top) return { title: 'Not found' }
  return {
    ...website({
      title: `Archive · ${top.name}`,
      name: 'Archive',
      description: undefined,
      path: archiveHref(top),
      updatedAt: top.updatedAt,
      siteName: top.name,
    }),
    alternates: feedsOf([top]),
  }
}

export async function generateViewport(props: Props): Promise<Viewport> {
  const { tree, top } = await topAt(props)
  return top ? { themeColor: themeColorOf(designOf(top), contextStyle(tree, top)) } : {}
}

const firstOf = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function ArchivePage(props: Props) {
  const { tree, top } = await topAt(props)
  if (!top) notFound()

  const query = await props.searchParams
  const page = Math.max(1, Number.parseInt(firstOf(query.page) ?? '', 10) || 1)
  const requested = firstOf(query.type)
  const design = designOf(top)
  const designTypes = isDesign(design) ? typesOf(design) : []
  const type = designTypes.includes(requested as ArticleType) ? (requested as ArticleType) : null
  const ids = idsBelow(tree, top)
  const [result, inUse] = await Promise.all([getArticlesPage(ids, page, { type }), getTypesInUse(ids)])
  const types = designTypes.filter((candidate) => inUse.has(candidate))
  const views = DESIGN_VIEWS[design]
  return <views.Archive page={page} result={result} top={top} type={type} types={types} />
}
