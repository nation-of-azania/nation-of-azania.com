import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { IntlMark } from '@/components/intl/IntlMark'
import { Crest } from '@/components/site/Crest'
import { articleHref, formatDate, kickerOf } from '@/components/site/format'
import type { Design } from '@/contexts/designs'
import type { Headline, Paper } from '@/lib/azeegle'

/**
 * The papers on Azeegle's stand: the latest of each as a sheet in its own
 * dress, nameplate and all, with what Azeegle has to do with it printed at
 * the foot. The sheets are type alone, no pictures: a front page that
 * loads nothing but itself.
 */

type Dress = {
  /** What the paper is called in a row of links. */
  short: string
  /** What Azeegle has to do with it. */
  relation: string
  nameplate: (paper: Paper) => ReactNode
  /** Classes: the sheet, its rules, a kicker, the lead's headline, the others', an excerpt, the foot. */
  sheet: string
  rule: string
  kicker: string
  lead: string
  headline: string
  excerpt: string
  foot: string
}

/**
 * How each design's paper is dressed. A paper in a design that isn't here
 * is not on the stand: Azeegle carries what Azeegle carries. (So a new
 * design is left out until it's given a dress, rather than printed bare.)
 */
const DRESS: Partial<Record<Design, Dress>> = {
  gazette: {
    short: 'Gazette',
    relation: 'A public service, run by Azeegle Gov.',
    nameplate: () => (
      <span className="block">
        <span aria-hidden="true" className="block h-1 bg-flag-saffron" />
        <span aria-hidden="true" className="block h-px bg-flag-coral" />
        <span className="flex h-[5.5rem] items-center gap-3.5 bg-sea-900 px-6 text-sand-50">
          <Crest className="h-11 w-auto shrink-0 text-saffron-300" />
          <span className="flex flex-col">
            <span className="font-mark text-xl uppercase leading-none tracking-[0.3em]">Azania</span>
            <span className="mt-2 text-[10px] uppercase leading-none tracking-[0.18em] text-sand-200/80">
              Official Gazette of the Nation
            </span>
          </span>
        </span>
      </span>
    ),
    sheet: 'bg-sand-50 text-ink-900',
    rule: 'border-sand-300',
    kicker: 'uppercase tracking-[0.18em] text-saffron-600',
    lead: 'font-display text-[1.75rem] leading-[1.14] text-sea-950 hover:text-sea-600',
    headline: 'font-display text-lg leading-snug text-ink-900 hover:text-sea-600',
    excerpt: 'text-ink-500',
    foot: 'text-ink-500',
  },
  times: {
    short: 'Times',
    relation: 'An Azeegle company.',
    // 93px tall like the others: the name, and the red band with what it says of itself.
    nameplate: (paper) => (
      <span className="block">
        <span className="flex h-[65px] items-center justify-center px-4">
          <span className="whitespace-nowrap font-nameplate text-[2.4rem] font-bold leading-none tracking-[-0.01em] text-news-900">
            {paper.top.name}
          </span>
        </span>
        <span className="flex h-7 items-center justify-center bg-cinnabar px-4 text-center font-desk text-[13px] font-semibold leading-none text-white">
          {paper.top.tagline || 'Independent of the Chancellery'}
        </span>
      </span>
    ),
    sheet: 'bg-news-50 text-news-900 font-desk',
    rule: 'border-news-900',
    kicker: 'text-[13px]! font-bold text-cinnabar',
    lead: 'font-news text-[1.9rem] font-bold leading-[1.04] tracking-[-0.018em] text-news-900 hover:text-cinnabar',
    headline: 'font-news text-xl font-bold leading-[1.12] tracking-[-0.01em] text-news-900 hover:text-cinnabar',
    excerpt: 'font-story text-[17px]! leading-[1.42]! text-news-900',
    foot: 'text-news-500',
  },
  international: {
    short: 'International',
    relation: 'Powered by Azeegle.',
    nameplate: (paper) => (
      <span className="flex h-[93px] items-center gap-3.5 border-b border-paper-300 px-6">
        <IntlMark className="h-10 w-10 shrink-0 text-verdigris-700" />
        <span className="font-record text-[1.6rem] font-medium leading-none tracking-tight text-graphite-900">
          {paper.top.name}
        </span>
      </span>
    ),
    sheet: 'bg-paper-50 text-graphite-900',
    rule: 'border-paper-200',
    kicker: 'font-mono uppercase tracking-[0.1em] text-verdigris-700',
    lead: 'font-record text-[1.45rem] font-medium leading-[1.2] text-graphite-900 hover:text-verdigris-700',
    headline: 'font-record text-base leading-snug text-graphite-900 hover:text-verdigris-700',
    excerpt: 'text-graphite-700',
    foot: 'text-graphite-500',
  },
}

/** The papers Azeegle carries, with what each is called in a row of links. */
export const carried = (papers: Paper[]): (Paper & { short: string })[] =>
  papers.flatMap((paper) => {
    const dress = DRESS[paper.design]
    return dress ? [{ ...paper, short: dress.short }] : []
  })

function Kicker({ article, className }: { article: Headline; className: string }) {
  const dateTime = article.publishedAt ?? article.createdAt
  return (
    <p className={cn('flex flex-wrap justify-between gap-x-4 text-[11px]', className)}>
      <span>{kickerOf(article).parts.join(' · ')}</span>
      <time className="whitespace-nowrap font-normal" dateTime={dateTime}>
        {formatDate(dateTime)}
      </time>
    </p>
  )
}

/** A paper's front as a sheet; none for a paper Azeegle doesn't carry. */
export function Sheet({ paper }: { paper: Paper }) {
  const dress = DRESS[paper.design]
  if (!dress) return null
  const [lead, ...rest] = paper.headlines
  const name = paper.design === 'gazette' ? 'The Azania Gazette' : paper.top.name
  return (
    <section
      aria-label={name}
      className={cn(
        'flex flex-col shadow-[0_1px_2px_rgba(11,42,64,0.16),0_14px_30px_-12px_rgba(11,42,64,0.28)]',
        // With nothing printed yet, a short sheet rather than a tall blank one beside a full paper.
        !lead && 'self-start',
        dress.sheet,
      )}
    >
      <h3>
        <Link
          aria-label={name}
          className="block transition-opacity hover:opacity-90 focus-visible:outline-azeegle-sea"
          href={paper.href}
          prefetch={false}
        >
          {dress.nameplate(paper)}
        </Link>
      </h3>
      <div className="flex flex-1 flex-col px-6 pb-5 pt-6">
        {lead ? (
          <article>
            <Kicker article={lead} className={dress.kicker} />
            <h4 className="mt-2.5 text-balance">
              <Link className={cn('transition-colors', dress.lead)} href={articleHref(lead)} prefetch={false}>
                {lead.title}
              </Link>
            </h4>
            {lead.excerpt ? (
              <p className={cn('mt-3 line-clamp-4 text-[15px] leading-relaxed', dress.excerpt)}>{lead.excerpt}</p>
            ) : null}
          </article>
        ) : (
          <p className={cn('text-[15px]', dress.excerpt)}>Nothing has been printed yet.</p>
        )}
        {rest.map((article, index) => (
          <article className={cn('border-t pt-4', index ? 'mt-4' : 'mt-6', dress.rule)} key={article.id}>
            <Kicker article={article} className={dress.kicker} />
            <h4 className="mt-1.5">
              <Link className={cn('transition-colors', dress.headline)} href={articleHref(article)} prefetch={false}>
                {article.title}
              </Link>
            </h4>
          </article>
        ))}
        <p className={cn('mt-auto pt-8 text-[13px]', dress.foot)}>{dress.relation}</p>
      </div>
    </section>
  )
}

export function Newsstand({ papers }: { papers: Paper[] }) {
  return (
    <div className={cn('grid gap-x-7 gap-y-9 md:grid-cols-2', papers.length > 2 && 'lg:grid-cols-3')}>
      {papers.map((paper) => (
        <Sheet key={paper.top.id} paper={paper} />
      ))}
    </div>
  )
}
