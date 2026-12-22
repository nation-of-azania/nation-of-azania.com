import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { RichText } from '@/components/RichText'
import { Breadcrumb } from '@/components/site/Breadcrumb'
import { Emblem } from '@/components/site/Emblem'
import { FeedLink } from '@/components/site/FeedLink'
import { dress } from '@/components/styles'
import { inRows, rowsOf } from '@/components/times/compose'
import { COLUMN } from '@/components/times/Masthead'
import { Rows } from '@/components/times/Rows'
import { SHEET_PAGE, SheetEdge } from '@/components/times/sheet'
import { contextHref, emblemOf, feedHref } from '@/lib/site'

import type { SectionProps } from '../types'

/**
 * A desk of the Times (Markets, Opinion…) at any depth: its name in the
 * nameplate's blackletter over its own line, the desks and pages within it,
 * then its stories, pinned first, the first across the page and the rest in
 * rows. A desk in a style has its head on the style's sheet, in the style's
 * faces and with its mark; the stories below wear the style themselves.
 */
export function Section({ context, chain, style, subContexts, pages, pinned, latest }: SectionProps) {
  const { attrs, Mark, boxed } = dress('times', style)
  const ancestors = chain.slice(0, -1)
  const stories = [...pinned, ...latest]
  const within = [
    ...subContexts.map((child) => ({ href: contextHref(child), label: child.name })),
    ...pages,
  ]

  return (
    <>
      <header {...attrs} className={cn('text-(--story-ink)', boxed && SHEET_PAGE)}>
        <div className={COLUMN}>
          <div className={cn('flex items-center justify-between gap-x-10 pt-7 md:pt-11', boxed ? 'pb-7 md:pb-9' : 'pb-6 md:pb-8')}>
            <div className="min-w-0">
              {/* The masthead names the paper; only a desk within a desk needs the way back up. */}
              {ancestors.length > 1 ? (
                <Breadcrumb
                  chain={ancestors}
                  className="mb-3 text-[14px] font-semibold"
                  linkClassName="text-(--accent-ink) underline-offset-4 hover:underline"
                  separatorClassName="text-(--story-quiet)"
                />
              ) : null}
              <h1 className="text-balance font-nameplate font-(--headline-weight) text-[length:calc(clamp(44px,8vw,92px)*var(--headline-size))] leading-[0.88]">
                {context.name}
              </h1>
              {context.tagline ? (
                <p className="mt-4 max-w-[760px] font-story text-xl leading-[1.35] md:text-[25px]">{context.tagline}</p>
              ) : null}
              {/* Follow the desk: in its own ink, so GirlieTea's reads in its berry. */}
              <p className="mt-4">
                <FeedLink
                  className="text-(--accent-ink) underline-offset-4 hover:underline"
                  href={feedHref(context)}
                  title={`${context.name} as an RSS feed`}
                >
                  Subscribe to {context.name}
                </FeedLink>
              </p>
            </div>
            <Emblem
              className="max-md:hidden"
              fallback={Mark ? <Mark className="h-24 w-24 text-(--accent-ink)" /> : null}
              media={emblemOf(chain)}
              size={128}
            />
          </div>
        </div>
        {boxed ? <SheetEdge /> : null}
      </header>

      <div className={cn(COLUMN, 'pb-8 md:pb-6')}>
        {within.length > 0 ? (
          <nav
            aria-label={`Within ${context.name}`}
            className={cn('flex flex-wrap gap-x-[26px] border-news-900 py-1', boxed ? 'border-b' : 'border-y')}
          >
            <span className="py-2 text-news-500">Within this desk</span>
            <ul className="contents font-semibold">
              {within.map((link) => (
                <li key={link.href}>
                  <Link className="block py-2 transition-colors hover:text-cinnabar" href={link.href}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {context.intro ? <RichText className="max-w-[660px] pb-9 pt-7" data={context.intro} tone="times" /> : null}

        {stories.length > 0 ? (
          // A styled desk's sheet ends the head by itself.
          <div className={cn((!boxed || within.length > 0) && 'border-t-4 border-news-900')}>
            <Rows rows={inRows(stories, [1, ...rowsOf(stories.length - 1)])} ruled />
          </div>
        ) : (
          <p className={cn('pt-6 font-story text-xl', !boxed && 'border-t-4 border-news-900')}>No stories have been filed on this desk yet.</p>
        )}
      </div>
    </>
  )
}
