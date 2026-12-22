import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { RichText } from '@/components/RichText'
import { Breadcrumb } from '@/components/site/Breadcrumb'
import { Emblem } from '@/components/site/Emblem'
import { FeedLink } from '@/components/site/FeedLink'
import { Board, Patch } from '@/components/underground/Board'
import { inkVars } from '@/components/underground/inks'
import css from '@/components/underground/press.module.css'
import { Pile, Strip } from '@/components/underground/Strip'
import { contextHref, emblemOf, feedHref } from '@/lib/site'

import type { SectionProps } from '../types'

const ACTION =
  'text-[15px] underline decoration-(--accent) decoration-2 underline-offset-4 hover:bg-(--accent)'

/**
 * A corner of an underground paper's board, or another paper that shares it:
 * its own name in its own second ink, its emblem (or the one above it), and
 * what hangs there, pinned pieces first.
 */
export function Section({ context, chain, subContexts, pages, pinned, latest }: SectionProps) {
  const articles = [...pinned, ...latest]
  return (
    <div data-board style={inkVars(context)} className="mx-auto max-w-6xl px-4 pb-4 pt-4 sm:px-6">
      <Breadcrumb
        chain={chain.slice(0, -1)}
        className="text-[13px]"
        linkClassName="underline underline-offset-4 hover:decoration-2"
        separatorClassName="text-aniline-900"
      />
      <header className="relative mt-4 flex items-start justify-between gap-6 pb-8">
        <div className="min-w-0">
          <h1
            className={cn(
              'text-balance font-stencil text-6xl font-extrabold leading-[0.9] text-aniline-700 md:text-8xl',
              css.overprint,
            )}
          >
            {context.name}
          </h1>
          {context.tagline ? (
            <p className="mt-4 max-w-2xl text-lg leading-relaxed">{context.tagline}</p>
          ) : null}
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
            {pages.map((page) => (
              <Link key={page.href} href={page.href} className={ACTION}>
                {page.label}
              </Link>
            ))}
            <FeedLink
              href={feedHref(context)}
              className={ACTION}
              title={`${context.name} as an RSS feed`}
            >
              New pieces by RSS
            </FeedLink>
          </p>
        </div>
        <Emblem media={emblemOf(chain)} size={96} className={css.emblem} />
      </header>

      {context.intro ? (
        <div className={cn('mb-10 max-w-2xl p-6 pt-8', css.paper)}>
          <span aria-hidden="true" className={css.tape} style={{ left: '12%' }} />
          <RichText data={context.intro} tone="underground" className="leading-relaxed" />
        </div>
      ) : null}

      {subContexts.length > 0 ? (
        <Pile className="mb-12">
          {subContexts.map((child, index) => (
            <Strip
              key={child.id}
              href={contextHref(child)}
              title={child.name}
              index={index}
              style={inkVars(child)}
              after={child.tagline}
            />
          ))}
        </Pile>
      ) : null}

      {articles.length > 0 ? (
        <Board articles={articles} here={context.id} />
      ) : (
        <div className="relative py-10">
          <Patch corner className="absolute right-0 top-2 hidden h-44 w-60 rotate-1 md:block" />
          <div data-stock="leaflet" className={cn('max-w-md p-6 pt-8', css.paper)}>
            <span aria-hidden="true" className={css.pin} />
            <p>Nothing hangs under {context.name} yet. The pins are here, though.</p>
          </div>
        </div>
      )}
    </div>
  )
}
