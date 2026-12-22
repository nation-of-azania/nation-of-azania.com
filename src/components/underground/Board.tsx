import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { articleHref, contextOf, resolveImage } from '@/components/site/format'
import type { Article } from '@/payload-types'

import { inkVars } from './inks'
import { lay, overlap } from './lay'
import { Kicker, Piece, Unfold } from './Piece'
import css from './press.module.css'
import { sheetOf, SHEETS } from './sheets'
import { Credit } from './Signature'

/** How many pieces share the head of the board with a large one. */
const HEAD = 3

/** The odd piece of real news: large, open flat, and with room around it. */
function Large({ article, here }: { article: Article; here: number }) {
  const image = resolveImage(article.featuredImage, 'hero')
  const sheet = sheetOf(article)
  return (
    <article
      data-stock={sheet}
      style={
        {
          ...inkVars(contextOf(article)),
          ...lay(article.id),
          '--tilt': '-0.4deg',
        } as React.CSSProperties
      }
      className={cn(
        'group p-5 pt-7 sm:p-8 lg:p-10',
        css.paper,
        sheet === 'leak' ? css.carbon : css.crease,
      )}
    >
      <span aria-hidden="true" className={css.pin} style={{ left: '3%', top: 10 }} />
      <span aria-hidden="true" className={css.pin} style={{ left: '97%', top: 6 }} />
      <Kicker article={article} here={here} className="max-sm:mt-2" />
      <h2
        className={cn(
          'mt-5 text-balance text-aniline-700',
          sheet === 'leak'
            ? cn('text-3xl font-bold leading-tight lg:text-5xl', css.typed)
            : cn(
                'font-stencil text-5xl font-extrabold leading-[0.92]',
                article.title.length <= 60 ? 'lg:text-7xl' : 'lg:text-6xl',
                css.overprint,
              ),
          sheet === 'manifesto' && 'uppercase',
        )}
      >
        <Link href={articleHref(article)} className="after:absolute after:inset-0">
          {article.title}
        </Link>
      </h2>
      {image ? (
        <div className={cn('mt-6', css.photo)}>
          <Image
            src={image.url}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes="(min-width: 1024px) 660px, 88vw"
            priority
            className="aspect-[3/2] w-full object-cover"
          />
        </div>
      ) : null}
      {article.excerpt ? (
        <p className="mt-5 max-w-xl text-lg leading-relaxed">{article.excerpt}</p>
      ) : null}
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
        <Unfold>{SHEETS[sheet].more}</Unfold>
        <Credit article={article} />
      </div>
    </article>
  )
}

/** Where something was torn down: a paler patch of cork, four pinholes, and now and then a corner still under its pin. */
export function Patch({ className, corner = false }: { className?: string; corner?: boolean }) {
  return (
    <div aria-hidden="true" className={cn(css.patch, className)}>
      {corner ? (
        <>
          <span className={css.corner} />
          <span className={css.pin} style={{ left: 12, top: 4 }} />
        </>
      ) : null}
    </div>
  )
}

/** The cork a short list leaves bare, with the marks of what used to hang there. */
function Bare({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('relative min-h-64', className)}>
      <Patch corner className="absolute left-[6%] top-[8%] h-44 w-[54%] rotate-[1.5deg]" />
      <Patch className="absolute right-[2%] top-[56%] h-24 w-[32%] -rotate-2" />
    </div>
  )
}

/**
 * The board: everything given to it, pinned pieces first and then newest
 * first, in that order in the page whatever it looks like. When one of the
 * first few is long (a leaflet, a leak, a manifesto), it hangs large at the
 * head with the others of those few beside it; everything after is scattered
 * in columns. With only a few pieces the bare cork is left to show. `here`
 * is the context whose board it is, which its own pieces needn't name.
 */
export function Board({ articles, here }: { articles: Article[]; here: number }) {
  const lead = articles.slice(0, HEAD).find((article) => !SHEETS[sheetOf(article)].short)
  const head = lead ? articles.slice(0, HEAD) : []
  const rest = articles.slice(head.length)
  return (
    <>
      {lead ? (
        <ul className="grid gap-x-7 gap-y-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr]">
          {head.map((article) => (
            <li
              key={article.id}
              className={
                article === lead ? 'lg:col-start-1 lg:row-span-3 lg:row-start-1' : 'lg:col-start-2'
              }
            >
              {article === lead ? (
                <Large article={article} here={here} />
              ) : (
                <Piece article={article} here={here} />
              )}
            </li>
          ))}
          {head.length < HEAD ? (
            <li aria-hidden="true" className="lg:col-start-2">
              <Bare />
            </li>
          ) : null}
        </ul>
      ) : null}
      {rest.length > 0 ? (
        <ul className={cn(lead && 'mt-5', css.scatter)}>
          {rest.map((article) => (
            <li key={article.id} style={overlap(article.id)}>
              <Piece article={article} here={here} />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}
