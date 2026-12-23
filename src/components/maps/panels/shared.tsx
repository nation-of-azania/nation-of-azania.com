import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { articleHref, formatDate, kickerOf, minecraftHeadUrl } from '@/components/site/format'
import type { Described } from '@/lib/describe'
import { spoken, type MapPlace, type MapTown } from '@/maps/data'
import { PlaceIcon } from '@/maps/icons'
import { isBedrockName } from '@/maps/players'
import { PLACE_CATEGORIES } from '@/maps/registry'
import { placeHref, townHref } from '@/maps/url'
import type { Article } from '@/payload-types'

import { placeColour } from '../layers/PlacesLayer'
import { Head } from '../ui/Head'
import { HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'

/**
 * The furniture of the panels on /maps, in the Gazette's hand: an eyebrow
 * over a display title, facts as a definition list, sections under a
 * hairline, and the links back into the papers. Each piece can carry a
 * hint (ui/Hint.tsx) on a small mark beside its words, for what would
 * otherwise be a line of small print: where the page's data comes from,
 * how a figure is reckoned, what a section's rows mean.
 */

export const EYEBROW =
  'font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-saffron-600'

/** A town or site as its description names it (./About.tsx): which, its mayor as the map has them, and how the editor heads itself. */
export type AboutOf = { town: Described; ruler: string | null; name: string; site: boolean }

export const aboutOurs = (town: MapTown): AboutOf => ({
  town: { kind: 'town', id: town.id },
  ruler: town.ruler,
  name: spoken(town.name),
  site: town.kind !== 'town',
})

/** A link in a panel's text. */
export const LINK = 'text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900'

export function PanelHead({
  eyebrow,
  title,
  hint,
  children,
}: {
  eyebrow: ReactNode
  title: string
  /** Where the page's data comes from, and what it keeps: a hint on the eyebrow's mark. */
  hint?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="px-4 pt-4">
      <p className={EYEBROW}>
        {eyebrow}
        {hint ? <HintMark label="About this page" text={hint} /> : null}
      </p>
      <h1 className="mt-1 text-balance font-display text-2xl leading-tight text-sea-950">
        {title}
      </h1>
      {children}
    </header>
  )
}

export function PanelSection({
  title,
  hint,
  action,
  children,
  flush = false,
}: {
  title: string
  /** What the section's rows are and where they come from: a hint on a mark beside the title. */
  hint?: ReactNode
  action?: ReactNode
  children: ReactNode
  flush?: boolean
}) {
  return (
    <section className="mt-5 border-t border-sand-300 pt-3">
      <div className="flex items-baseline justify-between gap-3 px-4">
        <h2 className="font-display text-lg text-sea-900">
          {title}
          {hint ? <HintMark label={`About ${title.toLowerCase()}`} text={hint} /> : null}
        </h2>
        {action}
      </div>
      <div className={cn('mt-1.5', !flush && 'px-4')}>{children}</div>
    </section>
  )
}

export function Facts({ items }: { items: { label: string; value: ReactNode; hint?: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {items.map((item) => (
        <div className="min-w-0" key={item.label}>
          <dt className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
            {item.label}
            {item.hint ? <HintMark label={`About ${item.label.toLowerCase()}`} text={item.hint} /> : null}
          </dt>
          <dd className="mt-0.5 break-words text-[15px] text-ink-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * A town's ruler, pictured at the head of its page: their head in the
 * Gazette's frame, or the town's own monogram for one with no ruler. The
 * skin service has only a stock head for a Bedrock player, so theirs is the
 * monogram the rest of the map gives them (ui/Head.tsx), in the same frame.
 */
export function RulerHead({ ruler, town }: { ruler: string | null; town: string }) {
  if (ruler && isBedrockName(ruler))
    return (
      <span className="shrink-0 border border-sand-300 bg-sand-100 p-0.5">
        <Head className="rounded-none! shadow-none!" name={ruler} px={40} />
      </span>
    )
  return (
    <BylineAvatar
      byline={{ name: ruler ?? town, avatar: ruler ? { url: minecraftHeadUrl(ruler), alt: '', pixelated: true } : undefined }}
      size={40}
      tone="gazette"
    />
  )
}

/** A place as a row: its pin, name and category, and its lead photo, small, where it has one. */
export function PlaceRow({ place, town }: { place: MapPlace; /** Its town, by name, where the row should say it. */ town?: string }) {
  return (
    <Link
      className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100"
      href={placeHref(place.id)}
    >
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sand-50"
        style={{ background: placeColour(place) }}
      >
        <PlaceIcon category={place.category} className="h-3.5 w-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
          {place.name}
        </span>
        <span className="block truncate text-[13px] text-ink-500">
          {PLACE_CATEGORIES[place.category].label}
          {town ? ` · ${town}` : ''}
        </span>
      </span>
      {place.photos[0] ? (
        // Beside its name, so no words of its own. The smallest copy made on upload, fetched only near the screen.
        // eslint-disable-next-line @next/next/no-img-element -- as it is: Next's optimiser has a small monthly allowance
        <img
          alt=""
          className="h-10 w-[3.25rem] shrink-0 bg-sand-200 object-cover"
          decoding="async"
          height={40}
          loading="lazy"
          src={place.photos[0].thumb}
          width={52}
        />
      ) : null}
    </Link>
  )
}

/** The articles about something, as the papers' own clippings: kicker, title, date. */
export function ArticleLinks({ articles, emptyNote }: { articles: Article[]; emptyNote: string }) {
  if (articles.length === 0) return <p className="text-[15px] italic text-ink-500">{emptyNote}</p>
  return (
    <ul className="divide-y divide-sand-300/70">
      {articles.map((article) => {
        const { parts } = kickerOf(article)
        const paper =
          article.context && typeof article.context === 'object'
            ? article.context.path?.split('/')[1]
            : null
        // Underground papers are any number, each under its own name: "The Name" of "The Name › A Column". So is Azeegle News.
        const named =
          (article.design === 'underground' || article.design === 'hub') && article.context && typeof article.context === 'object'
            ? (article.context.label ?? article.context.name).split(' › ')[0]
            : null
        const date = formatDate(article.publishedAt ?? article.createdAt)
        return (
          <li key={article.id}>
            <Link className="group block py-2.5" href={articleHref(article)}>
              <span className="flex items-center gap-2 font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
                <Icon className="h-3 w-3 text-saffron-600" name="article" />
                {named
                  ? named
                  : paper === 'times'
                    ? 'The Azanian Times'
                    : paper === 'intl'
                      ? 'International'
                      : 'The Gazette'}
                {parts.length ? <span aria-hidden="true">·</span> : null}
                {parts.join(' · ')}
              </span>
              <span className="mt-0.5 block font-display text-base leading-snug text-sea-900 group-hover:text-sea-700">
                {article.title}
              </span>
              {date ? <span className="block text-[13px] text-ink-400">{date}</span> : null}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export function TownLink({ town, className }: { town: MapTown; className?: string }) {
  return (
    <Link
      className={cn(
        'text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900',
        className,
      )}
      href={townHref(town.slug)}
    >
      {spoken(town.name)}
    </Link>
  )
}


/** "$27,036": a sum of the server's money, to the dollar, as the panels say a town's bank or a mayor's purse. */
export const money = (value: number): string => `$${Math.round(value).toLocaleString('en-GB')}`
