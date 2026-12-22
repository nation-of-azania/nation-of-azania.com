import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { RichText } from '@/components/RichText'
import { FeedLink } from '@/components/site/FeedLink'
import { Board, Patch } from '@/components/underground/Board'
import { inkVars } from '@/components/underground/inks'
import css from '@/components/underground/press.module.css'
import { Pile, Strip } from '@/components/underground/Strip'
import { archiveHref, contextHref, feedHref } from '@/lib/site'

import type { HomeProps } from '../types'

const HEADING = 'font-stencil text-3xl font-extrabold leading-none text-aniline-700'
const ACTION =
  'underline decoration-(--accent) decoration-[3px] underline-offset-4 hover:bg-(--accent)'

/**
 * An underground paper's front: a notice board. The odd piece of real news
 * hangs large; around and below it are the stories, worries and small ads of
 * whoever came by, most of them read where they hang (Board.tsx). It works
 * for any paper: one with a single leaflet up, and one with nothing at all.
 */
export function Home({ top, sections, pages, pinned, latest }: HomeProps) {
  const articles = [...pinned, ...latest]
  return (
    <div data-board data-front className="mx-auto max-w-6xl px-4 pb-4 pt-5 sm:px-6">
      <h1 className="sr-only">{top.name}</h1>
      {articles.length > 0 ? (
        <Board articles={articles} here={top.id} />
      ) : (
        <div className="relative py-10 sm:py-16">
          <Patch corner className="absolute left-0 top-6 hidden h-56 w-64 -rotate-1 sm:block" />
          <Patch className="absolute right-[4%] top-0 hidden h-40 w-52 rotate-2 md:block" />
          <Patch className="absolute bottom-0 right-[16%] hidden h-36 w-72 -rotate-[1.5deg] md:block" />
          <div
            data-stock="leaflet"
            className={cn('mx-auto max-w-md p-7 pt-9 text-center', css.paper)}
          >
            <span aria-hidden="true" className={css.pin} />
            <p className={cn('text-balance', HEADING)}>The board is empty.</p>
            <p className="mt-4 leading-relaxed">
              Azeegle says the cork looks happier like this. Come back after dark.
            </p>
          </div>
        </div>
      )}

      {sections.length > 0 ? (
        <section aria-labelledby="corners" className="mt-14">
          <h2 id="corners" className={HEADING}>
            Other corners of the board
          </h2>
          <Pile className="mt-5">
            {sections.map((section, index) => (
              <Strip
                key={section.id}
                href={contextHref(section)}
                title={section.name}
                index={index}
                style={inkVars(section)}
                after={section.tagline}
              />
            ))}
          </Pile>
        </section>
      ) : null}

      <section aria-label={`About ${top.name}`} className="mt-14">
        <div className={cn('max-w-2xl p-6 pt-8 sm:p-8', css.paper)}>
          <span aria-hidden="true" className={css.tape} style={{ left: '12%' }} />
          {top.intro ? (
            <RichText data={top.intro} tone="underground" className="leading-relaxed" />
          ) : (
            <>
              <h2 className={HEADING}>House rules</h2>
              <ol className="mt-4 list-decimal space-y-1.5 pl-7 leading-relaxed">
                <li>Read whatever you like.</li>
                <li>Take a copy, leave the pin.</li>
                <li>If anybody asks, this is a wall.</li>
              </ol>
            </>
          )}
          <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
            <Link href={archiveHref(top)} prefetch={false} className={ACTION}>
              Everything that ever hung here
            </Link>
            {pages.map((page) => (
              <Link key={page.href} href={page.href} className={ACTION}>
                {page.label}
              </Link>
            ))}
            <FeedLink href={feedHref(top)} className={ACTION} title={`${top.name} as an RSS feed`}>
              New pieces by RSS
            </FeedLink>
          </p>
        </div>
      </section>
    </div>
  )
}
