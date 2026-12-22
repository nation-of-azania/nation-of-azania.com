import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { articleHref, formatDate, resolveByline, resolveImage } from '@/components/site/format'
import { dress } from '@/components/styles'
import { getArticleStyle } from '@/lib/site'
import type { Article } from '@/payload-types'

import { SHEET_CARD } from './sheet'
import { datelineOf, HEADLINE, Kicker } from './Story'

/**
 * A story in the archive's index: the date in the margin, the story, its
 * picture small at the end of the line. A story in a style keeps its
 * colours, its face and its sheet here too. `eager` is for the ones at the
 * top, whose pictures aren't left to load later.
 */
export async function Listing({ article, eager = false }: { article: Article; eager?: boolean }) {
  const image = resolveImage(article.featuredImage, 'card')
  const byline = resolveByline(article)
  const worn = dress('times', await getArticleStyle(article))
  const at = datelineOf(article)
  return (
    <article
      {...worn.attrs}
      className={cn(
        'group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 md:grid-cols-[170px_minmax(0,1fr)_auto] md:gap-x-[30px]',
        worn.boxed && `${SHEET_CARD} p-[18px] md:px-[22px] md:py-5`,
      )}
    >
      <p className="col-span-2 mb-1.5 flex gap-x-1.5 text-[14px] md:col-span-1 md:mb-0 md:block">
        <time className="text-(--story-quiet) md:block md:leading-[1.5]" dateTime={at}>
          {formatDate(at)}
        </time>
      </p>
      <div className="min-w-0">
        <Kicker article={article} className="text-[14px]" worn={{ tag: worn.tag }} />
        <h2
          className={cn(
            HEADLINE,
            'mt-1 leading-[1.05] tracking-[calc(var(--headline-tight)*-0.015em)] [--at:26px] md:[--at:33px]',
          )}
        >
          <Link
            className="transition-colors after:absolute after:inset-0 group-hover:text-(--accent-ink)"
            href={articleHref(article)}
          >
            {article.title}
          </Link>
        </h2>
        {article.excerpt ? (
          <p className="mt-2 line-clamp-3 max-w-[660px] font-story text-lg leading-[1.42] text-(--story-ink) max-md:hidden">
            {article.excerpt}
          </p>
        ) : null}
        {byline ? (
          <p className="mt-2.5 text-[14px] text-(--story-quiet)">
            <strong className="font-bold text-(--story-ink)">{byline.name}</strong>
            {byline.title ? <span className="max-md:hidden">, {byline.title}</span> : null}
          </p>
        ) : null}
      </div>
      {image ? (
        <Image
          alt={image.alt}
          className="aspect-square w-[104px] bg-(--accent-wash) object-cover md:aspect-[3/2] md:w-[220px]"
          height={image.height}
          loading={eager ? 'eager' : 'lazy'}
          sizes="(min-width: 768px) 220px, 104px"
          src={image.url}
          width={image.width}
        />
      ) : null}
    </article>
  )
}
