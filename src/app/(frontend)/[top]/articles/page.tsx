import type { Metadata, Viewport } from 'next'
import { notFound } from 'next/navigation'

import { DESIGN_VIEWS } from '@/components/designs'
import { themeColorOf } from '@/components/og'
import { sectionOf } from '@/components/site/format'
import { isDesign, typesOf, type ArticleType } from '@/contexts/designs'
import { countTypes, findEntries, type RegisterEntry } from '@/gazette/register'
import { getRegister } from '@/lib/gazette'
import { getArticlesPage, getTypesInUse } from '@/lib/queries'
import { archiveHref, contextStyle, designOf, getSiteTree, idsBelow } from '@/lib/site'

import { feedsOf, website } from '../metadata'

/**
 * /<top>/articles: a paper's archive, by type (?type=…) and by page
 * (?page=…), and in the Gazette, whose archive is its register, by what a
 * reader searches for (?q=…). Its answer depends on the query, so it is rendered for every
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
  const name = designOf(top) === 'gazette' ? 'Register' : 'Archive'
  return {
    ...website({
      title: `${name} · ${top.name}`,
      name,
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

/** How many entries a page of the Gazette's register lists. */
const REGISTER_PAGE = 20

const officeOf = (entry: RegisterEntry): string => sectionOf(entry)?.name ?? ''

/** What a reader searched for, no longer than the field lets them write; null for nothing. */
const asked = (query: string | undefined): string | null => query?.trim().slice(0, 100) || null

const firstOf = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function ArchivePage(props: Props) {
  const { tree, top } = await topAt(props)
  if (!top) notFound()

  const search = await props.searchParams
  const page = Math.max(1, Number.parseInt(firstOf(search.page) ?? '', 10) || 1)
  const requested = firstOf(search.type)
  const design = designOf(top)
  const designTypes = isDesign(design) ? typesOf(design) : []
  const type = designTypes.includes(requested as ArticleType) ? (requested as ArticleType) : null
  const views = DESIGN_VIEWS[design]

  if (design === 'gazette') {
    const query = asked(firstOf(search.q))
    const found = query ? findEntries(await getRegister(top), query, officeOf) : await getRegister(top)
    const entries = type ? found.filter((entry) => entry.type === type) : found
    const register = {
      tree,
      query,
      entries: entries.slice((page - 1) * REGISTER_PAGE, page * REGISTER_PAGE),
      total: found.length,
      counts: countTypes(found, designTypes),
      pages: Math.ceil(entries.length / REGISTER_PAGE),
    }
    return <views.Archive page={page} register={register} result={null} top={top} type={type} types={[]} />
  }

  const ids = idsBelow(tree, top)
  const [result, inUse] = await Promise.all([getArticlesPage(ids, page, { type }), getTypesInUse(ids)])
  const types = designTypes.filter((candidate) => inUse.has(candidate))
  return <views.Archive page={page} result={result} top={top} type={type} types={types} />
}
