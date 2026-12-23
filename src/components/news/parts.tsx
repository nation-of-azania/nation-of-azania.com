import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { articleHref, formatDate, typeLabel } from '@/components/site/format'
import type { Firm, NewsItem } from '@/lib/press'
import type { Article } from '@/payload-types'

/**
 * What Azeegle News is built from (src/components/designs/hub). A headline
 * here leads to one of three places, and says which before it is read: a
 * branch, which is Azeegle's and holds licensed firms' articles; a firm's
 * own website, away from here; or The Azanian Times. Each kind has a mark,
 * a word and a shape of its own (never colour alone), the same wherever it
 * turns up.
 */

/** The measure of every page of Azeegle News. */
export const COLUMN = 'mx-auto w-full max-w-6xl px-5 md:px-6'

export const H1 = 'font-azeegle font-semibold leading-[1.02] tracking-[-0.02em] text-azeegle-ink'
export const H2 = 'font-azeegle text-[1.75rem] font-medium leading-[1.1] tracking-[-0.01em] text-azeegle-ink md:text-[2rem]'
export const TEXT_LINK = 'font-semibold text-azeegle-sea underline decoration-1 underline-offset-[3px] hover:decoration-2'
export const PILL =
  'inline-flex min-h-11 items-center rounded-full px-5 font-azeegle text-[1.0625rem] font-medium transition-colors'

/** When an article came out, or was begun if it hasn't. */
export const datelineOf = (article: Pick<Article, 'publishedAt' | 'createdAt'>) => article.publishedAt ?? article.createdAt

/**
 * The product's emblem: a sheet with Azania's sun coming up over its
 * headline, as it does in the eyes of the name. Decorative; the name goes
 * beside it.
 */
export function NewsEmblem({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <path className="fill-azeegle-lamp" d="M21 31A11 11 0 0 1 43 31Z" />
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 17A8 8 0 0 1 19 9H45A8 8 0 0 1 53 17V47A8 8 0 0 1 45 55H19A8 8 0 0 1 11 47Z" strokeWidth="7" />
        <path d="M20 32H44" strokeWidth="6" />
        <path d="M21 43.5H35" strokeWidth="5" />
      </g>
    </svg>
  )
}

const ICON = 'h-[1.05em] w-[1.05em] shrink-0'

/** A branch: Azeegle's lamp tower, since the branch is its house. */
const BranchIcon = () => (
  <svg aria-hidden="true" className={ICON} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 16 16">
    <path d="M3 14L5.2 5A2.9 2.9 0 0 1 10.8 5L13 14M4.3 9.5H11.7" />
  </svg>
)

/** Away: an arrow out of the frame. */
const AwayIcon = () => (
  <svg aria-hidden="true" className={ICON} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 16 16">
    <path d="M6.5 3H3V13H13V9.5M9 3H13V7M13 3L7.5 8.5" />
  </svg>
)

const KIND = 'inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-bold leading-tight'

/** Where a headline leads, in a word and a mark. */
export function Kind({ kind, children }: { kind: NewsItem['kind']; children: ReactNode }) {
  if (kind === 'times') {
    return (
      <span className={cn(KIND, 'rounded-none bg-news-900 pb-[3px] pt-[5px] font-nameplate text-[17px] font-bold leading-none text-news-50')}>{children}</span>
    )
  }
  return (
    <span className={cn(KIND, kind === 'branch' ? 'bg-azeegle-sea text-white' : 'border-2 border-dashed border-azeegle-ink bg-azeegle-glow py-[2px] text-azeegle-ink')}>
      {kind === 'branch' ? <BranchIcon /> : <AwayIcon />}
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </span>
  )
}

const CARD = 'relative flex flex-col rounded-3xl p-5 md:p-6'
const HEADLINE = 'text-balance font-azeegle font-medium leading-[1.14] tracking-[-0.005em] text-azeegle-ink [overflow-wrap:anywhere]'
/** The whole card is the link: its headline's, stretched over it. */
const STRETCH = 'outline-none after:absolute after:inset-0 after:rounded-[inherit] hover:text-azeegle-sea focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-azeegle-ink'
const SMALL = 'text-[14px] leading-snug text-azeegle-mute'

const On = ({ at }: { at: string }) => <time dateTime={at}>{formatDate(at)}</time>

/** A firm in a line: its name, and under which licence it writes. */
export function FirmLine({ firm, className }: { firm: Firm | null; className?: string }) {
  if (!firm) return null
  return (
    <span className={cn('[overflow-wrap:anywhere]', className)}>
      <strong className="font-bold text-azeegle-ink">{firm.name}</strong>
      {firm.number ? <span className="whitespace-nowrap"> · Licence No. {firm.number}</span> : null}
    </span>
  )
}

/** One headline on the front, of any of the three kinds. `lead` sets it large. */
export function Item({ item, lead = false, level: Level = 'h3' }: { item: NewsItem; lead?: boolean; level?: 'h2' | 'h3' }) {
  const size = lead ? 'text-[1.75rem] md:text-[2.25rem]' : 'text-[1.3125rem] md:text-[1.4375rem]'
  if (item.kind === 'away') {
    return (
      <article className={cn(CARD, 'border-2 border-dashed border-azeegle-shoal bg-transparent')}>
        <p>
          <Kind kind="away">Away: {item.host}</Kind>
        </p>
        <Level className={cn(HEADLINE, size, 'mt-3')}>
          <a className={STRETCH} href={item.link.url} rel="noopener nofollow ugc">
            {item.link.title}
            <span className="sr-only"> (leaves Azeegle for {item.host})</span>
          </a>
        </Level>
        {item.link.line ? <p className="mt-2 text-[16px] leading-normal text-azeegle-ink [overflow-wrap:anywhere]">{item.link.line}</p> : null}
        <p className={cn(SMALL, 'mt-3')}>
          <FirmLine firm={item.firm} />
        </p>
        <p className={cn(SMALL, 'mt-1')}>
          The firm put this link up on <On at={item.at} />. The page is its own and may have changed.
        </p>
      </article>
    )
  }
  const { article } = item
  const times = item.kind === 'times'
  return (
    <article className={cn(CARD, times ? 'rounded-none border-t-4 border-news-900 bg-news-50' : 'bg-white shadow-[0_1px_2px_rgba(11,42,64,0.1)]')}>
      <p>{times ? <Kind kind="times">The Azanian Times</Kind> : <Kind kind="branch">{item.branch.name} branch</Kind>}</p>
      <Level className={cn(times ? cn('text-balance font-news font-bold leading-[1.08] tracking-[-0.012em] text-news-900 [overflow-wrap:anywhere]', lead ? 'text-[1.875rem] md:text-[2.375rem]' : 'text-[1.375rem] md:text-[1.5rem]') : cn(HEADLINE, size), 'mt-3')}>
        <Link className={cn(STRETCH, times && 'hover:text-cinnabar focus-visible:after:outline-news-900')} href={articleHref(article)} prefetch={false}>
          {article.title}
        </Link>
      </Level>
      {article.excerpt ? (
        <p className={cn('mt-2 leading-normal', times ? 'font-story text-[17px] text-news-900' : 'text-[16px] text-azeegle-ink', lead ? 'line-clamp-4' : 'line-clamp-2')}>
          {article.excerpt}
        </p>
      ) : null}
      {times ? (
        <p className="mt-3 font-desk text-[14px] leading-snug text-news-500">
          {typeLabel(article)} · <On at={item.at} /> · An Azeegle company
        </p>
      ) : (
        <>
          <p className={cn(SMALL, 'mt-3')}>
            <FirmLine firm={item.firm} />
          </p>
          <p className={cn(SMALL, 'mt-1')}>
            {typeLabel(article)} · Published by the firm <On at={item.at} />
          </p>
        </>
      )}
    </article>
  )
}

/** An article in a branch, or in the list of all of them: a row, with whose it is. */
export function Row({ article, firm, branch }: { article: Article; firm: Firm | null; branch?: string }) {
  const at = datelineOf(article)
  return (
    <article className={cn(CARD, 'bg-white shadow-[0_1px_2px_rgba(11,42,64,0.1)]')}>
      {branch ? (
        <p className="mb-3">
          <Kind kind="branch">{branch} branch</Kind>
        </p>
      ) : null}
      <h2 className={cn(HEADLINE, 'text-[1.375rem] md:text-[1.625rem]')}>
        <Link className={STRETCH} href={articleHref(article)} prefetch={false}>
          {article.title}
        </Link>
      </h2>
      {article.excerpt ? <p className="mt-2 line-clamp-3 text-[16px] leading-normal md:text-[17px]">{article.excerpt}</p> : null}
      <p className={cn(SMALL, 'mt-3')}>
        <FirmLine firm={firm} />
      </p>
      <p className={cn(SMALL, 'mt-1')}>
        {typeLabel(article)} · Published by the firm <On at={at} />
      </p>
    </article>
  )
}

/** Who writes in Azeegle News and how to ask: the foot of its lists. */
export function WriteHere({ rulesHref, className }: { rulesHref: string; className?: string }) {
  return (
    <section aria-labelledby="write-here" className={cn('rounded-3xl bg-azeegle-ink p-6 text-white [&_:focus-visible]:outline-white', className)}>
      <h2 className="font-azeegle text-[1.5rem] font-medium leading-tight" id="write-here">
        Run a press firm in another nation?
      </h2>
      <p className="mt-2 text-[16px] leading-normal text-azeegle-sky">
        Azania’s Government licenses firms from abroad. A licensed firm publishes here itself, at once, and answers for what it says.
      </p>
      <p className="mt-5 flex flex-wrap gap-2.5">
        <Link className={cn(PILL, 'bg-azeegle-lamp text-azeegle-ink hover:bg-azeegle-glow')} href="/account/press" prefetch={false}>
          Apply for a licence
        </Link>
        <Link className={cn(PILL, 'border border-azeegle-sky text-white hover:bg-white/10')} href={rulesHref} prefetch={false}>
          Who may write
        </Link>
      </p>
    </section>
  )
}
