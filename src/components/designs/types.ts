import type { ReactNode } from 'react'
import type { PaginatedDocs } from 'payload'

import type { ArticleType } from '@/contexts/designs'
import type { StyleId } from '@/contexts/styles'
import type { RegisterEntry } from '@/gazette/register'
import type { FrontRecord } from '@/lib/gazette'
import type { ListChangeView, SanctionList } from '@/lib/sanctions'
import type { NavLink, SiteNav, SiteTree } from '@/lib/site'
import type { Article, Context, Page } from '@/payload-types'

/**
 * What every design implements: chrome around everything under a top-level
 * context, and a view for each kind of URL (see src/lib/site.ts). Routes
 * fetch the data; designs only render it.
 */

export type ShellProps = { nav: SiteNav; children: ReactNode }

/** A sanction list a front page points to (src/lib/sanctions.ts), in brief. */
export type SanctionListLink = {
  name: string
  /** What the list is and asks, in its keeper's words. */
  description: string | null
  href: string
  players: number
  /** When it last changed (ISO). */
  changedAt: string
}

/** /<top>: the top-level context's front page. */
export type HomeProps = {
  top: Context
  /** Its listed sub-contexts. */
  sections: Context[]
  /** Its standing pages (About, …). */
  pages: NavLink[]
  pinned: Article[]
  /** Newest first, pinned articles excluded. */
  latest: Article[]
  /** Its public sanction lists; a design that keeps none may ignore them. */
  sanctions?: SanctionListLink[]
  /** The Gazette's own reading of its entries, in place of `pinned` and `latest`, which are then empty. */
  record?: FrontRecord
}

/** /<top>/<sub>/…: a sub-context at any depth. */
export type SectionProps = {
  context: Context
  /** From the top-level context down to `context`, inclusive. */
  chain: Context[]
  /** The style the context wears (see contextStyle in src/lib/site.ts); null for the design's own look. */
  style: StyleId | null
  /** Its listed sub-contexts. */
  subContexts: Context[]
  /** Its standing pages. */
  pages: NavLink[]
  pinned: Article[]
  /** Newest first, pinned excluded; includes everything below `context`. */
  latest: Article[]
  /** In the Gazette, in place of `pinned` and `latest`. */
  record?: FrontRecord
}

/** /<top>/articles: every article under the top-level context. */
export type ArchiveProps = {
  top: Context
  result: PaginatedDocs<Article> | null
  page: number
  /** The type filter in force, if any. */
  type: ArticleType | null
  /** The design's types that have published articles, for filtering. */
  types: ArticleType[]
  /** In the Gazette, in place of `result` and `types`: the register, filtered and searched. */
  register?: RegisterView
}

/** The register, as one address asks for it. */
export type RegisterView = {
  tree: SiteTree
  /** What a reader searched for. */
  query: string | null
  /** The entries of this page. */
  entries: RegisterEntry[]
  /** How many the search finds, of any type, and how many of each. */
  total: number
  counts: { type: ArticleType; count: number }[]
  pages: number
}

/** /<top>/articles/<slug>. */
export type ArticleProps = {
  article: Article
  /** From the top-level context down to the article's context. */
  chain: Context[]
  /** The style the article wears (see articleStyle in src/lib/site.ts); null for the design's own look. */
  style: StyleId | null
  /** Draft mode: render PreviewTools. */
  draft: boolean
  /** In the Gazette, the entry before this one in the register (or after it, for the first). */
  neighbour?: RegisterEntry | null
}

/** /<context path>/<slug>: a standing page. */
export type PageProps = {
  page: Page
  chain: Context[]
  draft: boolean
}

/** /<top>/sanctions/<slug>: a public sanction list. */
export type SanctionListProps = {
  top: Context
  /** The context the list belongs to. */
  context: Context
  list: SanctionList
  /** Newest first. */
  changes: ListChangeView[]
  changedAt: string
}

/** The note over an article read through a draft link (src/components/DraftLink.tsx). */
export type DraftNoteProps = { expiresAt: string; published: boolean }

/** A view is a server component; it may be async (e.g. to resolve a card's style). */
type View<P> = (props: P) => ReactNode | Promise<ReactNode>

export type DesignViews = {
  Shell: View<ShellProps>
  Home: View<HomeProps>
  Section: View<SectionProps>
  Archive: View<ArchiveProps>
  Article: View<ArticleProps>
  Page: View<PageProps>
  /** For a design that sets these its own way; otherwise the routes' plain ones speak in its voice (--design-*). */
  SanctionList?: View<SanctionListProps>
  DraftNote?: View<DraftNoteProps>
}
