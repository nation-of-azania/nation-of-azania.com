import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { IntlMark } from '@/components/intl/IntlMark'
import { Sun } from '@/components/site/Flag'
import { articleHref, formatDate, kickerOf } from '@/components/site/format'
import type { Design } from '@/contexts/designs'
import { setNumber } from '@/gazette/figures'
import { numberOf, standingOf } from '@/gazette/record'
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
  /** Classes on the text, for a paper that keeps a margin; and what it prints there beside each article. */
  text?: string
  margin?: (article: Headline, lead: boolean) => ReactNode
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
    // 93px tall like the others: the name on the Gazette's red, and the sun rising over the strip from the yellow bar.
    nameplate: () => (
      <span className="block border-b-[9px] border-gazette-yellow bg-gazette-red text-white">
        <span className="flex h-[84px] items-center">
          <span className="flex w-16 shrink-0 justify-center self-end">
            <Sun className="block h-7 w-14" risen />
          </span>
          <span className="whitespace-nowrap pl-4 font-encode text-[1.6rem] font-black uppercase leading-[0.95] font-stretch-expanded">
            Azania
            <br />
            Gazette
          </span>
        </span>
      </span>
    ),
    // The painted strip runs down the sheet as it does the paper, the number of each entry on it.
    sheet: 'bg-linear-to-r from-gazette-orange from-[4rem] to-white to-[4rem] font-encode text-sea-950',
    text: 'pl-20! pr-5!',
    margin: (article, lead) => <Numbered article={article} lead={lead} />,
    rule: 'border-[#b4c0c8]',
    kicker: 'text-[13px]! font-bold text-sea-950',
    lead: 'text-[1.6rem] font-extrabold leading-[1.1] tracking-[-0.015em] font-stretch-semi-expanded text-sea-950 decoration-2 underline-offset-4 hover:underline',
    headline: 'text-[17px] font-bold leading-snug text-sea-950 decoration-2 underline-offset-4 hover:underline',
    excerpt: 'leading-[1.5]! text-sea-950',
    foot: 'text-[#3f5160]',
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

/** An entry's number on the Gazette's strip: white on red beside a decree in force, ink on the orange of the record, and painted over on a decree withdrawn. */
function Numbered({ article, lead }: { article: Headline; lead: boolean }) {
  const entry = numberOf(article)
  const standing = standingOf(article)
  if (!entry) return null
  const { narrow, edge } = setNumber(entry.number)
  return (
    <span
      className={cn(
        'absolute -left-20 flex w-16 justify-end pr-2.5 font-extrabold leading-[0.81]',
        // Down over the rule under it, so that two of one paint are one piece.
        lead ? '-top-6 bottom-[calc(-1.5rem-1px)] pt-6 text-[52px]' : 'bottom-[calc(-1rem-1px)] top-0 pt-4 text-[34px]',
        narrow ? 'font-stretch-condensed' : 'font-stretch-expanded',
        standing === 'in-force' ? 'bg-gazette-red text-white' : 'bg-gazette-orange',
        standing === 'withdrawn' ? 'text-gazette-over' : standing !== 'in-force' && 'text-sea-950',
      )}
    >
      <span style={{ marginRight: `${-edge}em` }}>
        <span className="sr-only">No. </span>
        {entry.number}
      </span>
    </span>
  )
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
      <div className={cn('flex flex-1 flex-col px-6 pb-5 pt-6', dress.text)}>
        {lead ? (
          <article className="relative">
            {dress.margin?.(lead, true)}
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
          <article className={cn('relative border-t pt-4', index ? 'mt-4' : 'mt-6', dress.rule)} key={article.id}>
            {dress.margin?.(article, false)}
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
