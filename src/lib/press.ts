import { cache } from 'react'

import { isForeignDesign } from '@/contexts/designs'
import type { Article, Context, NewsLink, PressLicence } from '@/payload-types'
import { companyHref } from '@/business/rules'
import { hostOf, licenceNumber, type Outlet } from '@/press/licence'

import { fromDatabase } from './database'
import { contextHref, designOf, getSiteTree, idsBelow, type SiteTree } from './site'

/**
 * Azeegle News as readers see it (the `hub` design, at /news): the newest
 * from three kinds of source, each saying where it leads. Branches, one for
 * each nation, hold articles by licensed firms; links lead to firms' own
 * websites; and the Azanian Times is linked to where it is. Of a firm only
 * what is readers' to know is read here: never an application, a refusal, a
 * reason or an account.
 */

export type Firm = {
  /** Its licence. */
  id: number
  name: string
  motto: string | null
  covers: string
  /** The player who answers for it. */
  publisher: string | null
  /** The nation it is from (or its town), as staff passed it. */
  home: string
  outlet: Outlet
  /** "example.org", for a firm with its own website, and its address. */
  host: string | null
  website: string | null
  /** "2026/1". */
  number: string | null
  grantedAt: string | null
  /** The day it was suspended, while it is: nothing new appears, what was passed stays. */
  suspendedAt: string | null
  /** The company that owns it, while that is open in the register of Azeegle Business. */
  owner: { id: number; name: string; href: string } | null
  /** Its nation's branch, for a firm that publishes with Azeegle. */
  branch: number | null
}

const idOf = (value: number | { id: number } | null | undefined) => (typeof value === 'number' ? value : value?.id)

/** Every firm with a licence in force or suspended, by name. Read once per render. */
export const getFirms = cache(async (): Promise<Firm[]> =>
  fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'press-licences',
      where: { state: { in: ['granted', 'suspended'] } },
      sort: 'name',
      pagination: false,
      limit: 0,
      depth: 0,
      select: { name: true, motto: true, covers: true, publisher: true, home: true, outlet: true, website: true, year: true, number: true, grantedAt: true, decidedAt: true, state: true, company: true, context: true },
    })
    const owned = [...new Set(docs.flatMap((licence) => idOf(licence.company) ?? []))]
    const { docs: companies } = owned.length
      ? await payload.find({ collection: 'companies', where: { and: [{ id: { in: owned } }, { state: { equals: 'registered' } }] }, pagination: false, limit: 0, depth: 0, select: { name: true, slug: true } })
      : { docs: [] }
    const owners = new Map(companies.map(({ id, name, slug }) => [id, { id, name, href: companyHref(slug) }]))
    return (docs as PressLicence[]).map(
      (licence): Firm => ({
        id: licence.id,
        name: licence.name,
        motto: licence.motto ?? null,
        covers: licence.covers,
        publisher: licence.publisher ?? null,
        home: licence.home,
        outlet: licence.outlet,
        host: licence.outlet === 'website' ? hostOf(licence.website) : null,
        website: licence.outlet === 'website' && hostOf(licence.website) ? licence.website! : null,
        number: licenceNumber(licence),
        grantedAt: licence.grantedAt ?? null,
        suspendedAt: licence.state === 'suspended' ? (licence.decidedAt ?? null) : null,
        owner: owners.get(idOf(licence.company) ?? -1) ?? null,
        branch: licence.outlet === 'azeegle' ? (idOf(licence.context) ?? null) : null,
      }),
    )
  }, []),
)

/** The firm an article in Azeegle News is by. */
export async function firmOf(article: Pick<Article, 'licence'>): Promise<Firm | null> {
  const id = idOf(article.licence)
  return id == null ? null : ((await getFirms()).find((firm) => firm.id === id) ?? null)
}

/** Azeegle News, if it's there. */
export const newsOf = (tree: SiteTree): Context | null => tree.roots.find((root) => isForeignDesign(designOf(root))) ?? null

/** What a headline in Azeegle News is made of. */
export type NewsArticle = Pick<Article, 'id' | 'title' | 'slug' | 'context' | 'type' | 'excerpt' | 'publishedAt' | 'createdAt' | 'licence' | 'design' | '_status'>

const HEADLINE = { title: true, slug: true, context: true, type: true, excerpt: true, publishedAt: true, createdAt: true, licence: true, design: true, _status: true } as const

async function latest(contexts: number[], limit: number): Promise<NewsArticle[]> {
  if (contexts.length === 0) return []
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'articles',
      where: { and: [{ _status: { equals: 'published' } }, { context: { in: contexts } }] },
      select: HEADLINE,
      sort: '-publishedAt',
      limit,
      pagination: false,
      depth: 1,
    })
    return docs as NewsArticle[]
  }, [])
}

/** The branches with something in them, by name: a branch opens with its first article, and is no page before. Read once per render. */
export const getBranches = cache(async (): Promise<Context[]> => {
  const tree = await getSiteTree()
  const news = newsOf(tree)
  const branches = news ? tree.childrenOf(news.id) : []
  if (branches.length === 0) return []
  const filled = await fromDatabase(async (payload) => {
    const counts = await Promise.all(
      branches.map((branch) =>
        payload.count({ collection: 'articles', where: { and: [{ _status: { equals: 'published' } }, { context: { in: idsBelow(tree, branch) } }] } }),
      ),
    )
    return counts.map(({ totalDocs }) => totalDocs > 0)
  }, branches.map(() => false))
  return branches.filter((_, index) => filled[index]).sort((a, b) => a.name.localeCompare(b.name))
})

export const isOpenBranch = async (id: number): Promise<boolean> => (await getBranches()).some((branch) => branch.id === id)

export type NewsLinkItem = Pick<NewsLink, 'id' | 'title' | 'line' | 'url'>

/** One thing in Azeegle News, and where it leads. */
export type NewsItem = { key: string; at: string } & (
  | { kind: 'branch'; article: NewsArticle; branch: Context; firm: Firm | null }
  | { kind: 'times'; article: NewsArticle }
  /** Away from the site. `host` is where to, "example.org". */
  | { kind: 'away'; link: NewsLinkItem; host: string; firm: Firm }
)

export type NewsFront = {
  /** All three kinds together, newest first. */
  items: NewsItem[]
  branches: Context[]
  /** The firms that publish on their own website and have a link up. */
  sites: Firm[]
}

const LINKS_SHOWN = 24

/** What was passed of firms' links, newest first; of one firm, or of all. */
async function latestLinks(limit = LINKS_SHOWN): Promise<Extract<NewsItem, { kind: 'away' }>[]> {
  const firms = new Map((await getFirms()).map((firm) => [firm.id, firm]))
  const docs = await fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'news-links',
      where: { state: { equals: 'passed' } },
      select: { title: true, line: true, url: true, firm: true, publishedAt: true, createdAt: true },
      sort: '-publishedAt',
      limit,
      pagination: false,
      depth: 0,
    })
    return docs as NewsLink[]
  }, [])
  return docs.flatMap((link) => {
    const firm = firms.get(idOf(link.firm) ?? -1)
    const host = hostOf(link.url)
    if (!firm || !host) return []
    return [{ key: `link-${link.id}`, at: link.publishedAt ?? link.createdAt, kind: 'away' as const, link: { id: link.id, title: link.title, line: link.line, url: link.url }, host, firm }]
  })
}

/** What Azeegle News shows on its front; without the Times (`times: 0`), what is new in it of its own. */
export async function getNewsFront({ own = 18, times = 8 }: { own?: number; times?: number } = {}): Promise<NewsFront> {
  const tree = await getSiteTree()
  const news = newsOf(tree)
  const timesTop = times ? tree.roots.find((root) => designOf(root) === 'times') : undefined
  const [ours, theirs, links, branches, firms] = await Promise.all([
    news ? latest(idsBelow(tree, news), own) : [],
    timesTop ? latest(idsBelow(tree, timesTop), times) : [],
    latestLinks(),
    getBranches(),
    getFirms(),
  ])
  const at = (article: NewsArticle) => article.publishedAt ?? article.createdAt
  const items: NewsItem[] = [
    ...ours.flatMap((article): NewsItem[] => {
      const branch = tree.ancestors(idOf(article.context) ?? -1)[1]
      return branch ? [{ key: `article-${article.id}`, at: at(article), kind: 'branch', article, branch, firm: firms.find((firm) => firm.id === idOf(article.licence)) ?? null }] : []
    }),
    ...theirs.map((article): NewsItem => ({ key: `article-${article.id}`, at: at(article), kind: 'times', article })),
    ...links.slice(0, own),
  ].sort((a, b) => b.at.localeCompare(a.at))
  const linked = new Set(links.map(({ firm }) => firm.id))
  return { items, branches, sites: firms.filter((firm) => linked.has(firm.id)) }
}

export const branchHref = (branch: Pick<Context, 'path'>): string => contextHref(branch)
