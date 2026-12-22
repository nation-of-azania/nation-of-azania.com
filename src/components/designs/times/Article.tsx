import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { PreviewTools } from '@/components/PreviewTools'
import { RichText } from '@/components/RichText'
import { locationChips } from '@/components/site/ArticleLocations'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { formatDate, kickerOf, resolveByline, resolveImage } from '@/components/site/format'
import { dress } from '@/components/styles'
import { CopyLink } from '@/components/times/CopyLink'
import { COLUMN } from '@/components/times/Masthead'
import { OwnerNote } from '@/components/times/OwnerNote'
import { SHEET_PAGE, SheetEdge } from '@/components/times/sheet'
import { datelineOf, HEADLINE, Kicker } from '@/components/times/Story'
import { contextHref } from '@/lib/site'

import type { ArticleProps } from '../types'

const OPINION_NOTE = 'A signed view, not the paper’s reporting.'

/** A picture broader than this is cut to the page's shape; a squarer one is shown whole, at the width of the text. */
const BROAD = 1.45

/**
 * A story in the Times, and nothing beside it but the story: a red kicker,
 * a great headline, the picture across the page, then who wrote it in the
 * margin and the text in one column, opening on the excerpt and a
 * blackletter initial and closing on a red square. A signed view shows its
 * writer large, over the Opinion desk's standing note. A story in a style
 * keeps all of this in the style's colours and faces, on the style's own
 * sheet if it has one, with the style's word and mark in the kicker and its
 * note under the byline.
 */
export function Article({ article, chain, style, draft }: ArticleProps) {
  const top = chain[0]
  const { section } = kickerOf(article)
  const byline = resolveByline(article)
  const hero = resolveImage(article.featuredImage, 'hero')
  const at = datelineOf(article)
  const opinion = article.type === 'opinion'
  const worn = dress('times', style)
  const note =
    worn.note ??
    (opinion ? (section?.name.toLowerCase() === 'opinion' && section.tagline) || OPINION_NOTE : null)
  const places = locationChips(article)
  // A draft has no address to pass on.
  const shareable = article._status === 'published' && !draft
  const broad = hero !== null && hero.width / hero.height >= BROAD
  const excerpt = article.excerpt?.trim()

  const picture = hero ? (
    <figure>
      <Image
        alt={hero.alt}
        className={cn(
          'bg-(--accent-wash)',
          broad ? 'aspect-[16/9] w-full object-cover max-md:-mx-[18px] max-md:w-screen max-md:max-w-none md:aspect-[2/1]' : 'w-full',
        )}
        height={hero.height}
        priority
        sizes={broad ? '(min-width: 1216px) 1168px, 100vw' : '(min-width: 768px) 660px, 100vw'}
        src={hero.url}
        width={hero.width}
      />
      {hero.alt ? <figcaption className="mt-[9px] text-[14px] text-(--story-quiet)">{hero.alt}</figcaption> : null}
    </figure>
  ) : null

  return (
    <article {...worn.attrs} className={cn('text-(--story-ink)', worn.boxed && `${SHEET_PAGE} flex grow flex-col`)}>
      {draft ? <PreviewTools /> : null}
      {worn.boxed ? <SheetEdge /> : null}
      <div className={cn(COLUMN, worn.boxed && 'grow')}>
        <header className="max-w-[1060px] pb-6 pt-7 md:pb-[30px] md:pt-11">
          <Kicker article={article} className="text-[15px] md:text-[16px]" link={contextHref} worn={worn} />
          <h1
            className={cn(
              HEADLINE,
              'mt-1.5 [overflow-wrap:anywhere] leading-[1] tracking-[calc(var(--headline-tight)*-0.024em)] md:mt-2.5 md:leading-[0.98]',
              article.title.length > 110
                ? '[--at:clamp(32px,4.4vw,56px)]'
                : '[--at:clamp(38px,5.6vw,72px)]',
            )}
          >
            {article.title}
          </h1>
        </header>

        {broad ? picture : null}

        <div
          className={cn(
            'grid gap-x-14 gap-y-6 pb-12 md:pb-16 lg:grid-cols-[212px_minmax(0,660px)] lg:grid-rows-[auto_1fr]',
            broad ? 'pt-7 md:pt-10' : 'pt-0 md:pt-2',
          )}
        >
          <div className="border-t-4 border-(--accent) pt-3.5 lg:row-start-1">
            <div className={cn('flex gap-3', opinion ? 'items-center lg:flex-col lg:items-start' : 'items-center')}>
              {byline && opinion ? (
                <>
                  <BylineAvatar byline={byline} className="lg:hidden" size={64} tone="times" />
                  <BylineAvatar byline={byline} className="max-lg:hidden" size={96} tone="times" />
                </>
              ) : byline ? (
                <BylineAvatar byline={byline} size={48} tone="times" />
              ) : null}
              <p className="min-w-0 leading-[1.35] text-(--story-quiet)">
                {byline ? (
                  <span className="block text-(--story-ink)">
                    By <strong className="font-bold">{byline.name}</strong>
                  </span>
                ) : null}
                {byline?.title ? <span className="block">{byline.title}</span> : null}
                <time className="block" dateTime={at}>
                  {formatDate(at)}
                </time>
              </p>
            </div>
            {note ? (
              <p className="mt-3.5 max-w-[660px] border-t border-(--hairline) pt-3 text-[14px] leading-[1.45] text-(--story-quiet)">
                {note}
              </p>
            ) : null}
          </div>

          <div className="min-w-0 max-w-[660px] lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {picture && !broad ? <div className="mb-7">{picture}</div> : null}
            {excerpt ? (
              <p
                className={cn(
                  'mb-[22px] font-story font-medium md:mb-[26px]',
                  excerpt.length > 260
                    ? 'text-[21px] leading-[1.38] md:text-2xl md:leading-[1.38]'
                    : 'text-[23px] leading-[1.34] md:text-[27px]',
                )}
              >
                {excerpt}
              </p>
            ) : null}
            <RichText data={article.content} story style={style} tone="times" />
            <OwnerNote article={article} className="mt-9" paper={top?.name ?? 'this paper'} />
          </div>

          {places.length > 0 || shareable ? (
            <aside
              aria-label={places.length > 0 ? 'In this story' : 'Share this story'}
              className="border-t border-(--hairline) pt-3.5 max-lg:max-w-[660px] lg:col-start-1 lg:row-start-2 lg:self-start"
            >
              {places.length > 0 ? (
                <>
                  <p className="font-bold">In this story</p>
                  <p className="mt-1 text-[14px] text-(--story-quiet)">On Azeegle Maps</p>
                  <ul className="mb-1.5 mt-0.5">
                    {places.map((place) => (
                      <li key={place.key}>
                        <Link
                          className="inline-block py-[3px] text-(--accent-ink) underline-offset-4 hover:underline"
                          href={place.href}
                        >
                          {place.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {shareable ? (
                <CopyLink className="cursor-pointer py-[3px] text-(--accent-ink) underline-offset-4 hover:underline" />
              ) : null}
            </aside>
          ) : null}
        </div>
      </div>
      {worn.boxed ? <SheetEdge /> : null}
    </article>
  )
}
