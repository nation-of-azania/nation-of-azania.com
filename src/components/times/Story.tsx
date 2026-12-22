import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import {
  articleHref,
  formatDate,
  kickerOf,
  resolveByline,
  resolveImage,
  type ResolvedByline,
} from '@/components/site/format'
import { dress, type Dress } from '@/components/styles'
import { getArticleStyle } from '@/lib/site'
import type { Article, Context } from '@/payload-types'

import { cut, isSigned, LONG_HEADLINE, opening } from './compose'
import { SHEET_CARD } from './sheet'

/**
 * A story as the Times lists it: a red kicker, a headline, a few lines, who
 * wrote it and when. Never a box drawn where a picture isn't: a story
 * without one is set larger instead. A signed view shows its writer's face
 * beside the kicker. A story in a style wears it wherever it is listed: its
 * colours and faces, its mark and its own word in the kicker, and its sheet
 * when it has one.
 */

/** "28 October", with the year once that is no longer this one. */
export function shortDate(value: string): string | null {
  const date = formatDate(value)
  const year = String(new Date().getFullYear())
  return date?.endsWith(` ${year}`) ? date.slice(0, -year.length - 1) : date
}

export const datelineOf = (article: Pick<Article, 'publishedAt' | 'createdAt'>) =>
  article.publishedAt ?? article.createdAt

/** An excerpt: on a phone its opening, wider all of it. */
function Teaser({ text }: { text: string }) {
  const [first, rest] = opening(text)
  return (
    <>
      {first}
      {rest ? <span className="max-md:hidden">{rest}</span> : null}
    </>
  )
}

/** The headline face at the style's own size and weight. Give it the size as `--at`. */
export const HEADLINE =
  'text-balance font-news font-(--headline-weight) text-[length:calc(var(--at)*var(--headline-size))] text-(--story-ink)'

/** "GirlieTea · Opinion", with a style's word before it and, on the story's own page, its mark. The desk is a link where `link` says how to write one. */
export function Kicker({
  article,
  worn,
  className,
  link,
}: {
  article: Article
  worn: { tag: Dress['tag']; Mark?: Dress['Mark'] }
  className?: string
  link?: (section: Context) => string
}) {
  const { section, parts } = kickerOf(article)
  // In a listing a style's word stands for the kind of story, to keep to a line.
  const words = worn.tag ? [worn.tag, ...(section && !link ? [section.name] : parts)] : parts
  return (
    <p className={cn('font-label font-(--headline-weight) text-(--accent-ink)', className)}>
      {worn.Mark ? <worn.Mark className="mr-1.5 inline-block h-[0.9em] w-[0.9em] align-[-0.06em]" /> : null}
      {words.map((word, index) => (
        <span key={word}>
          {index > 0 ? ' · ' : null}
          {link && section && word === section.name ? (
            <Link className="underline-offset-4 hover:underline" href={link(section)}>
              {word}
            </Link>
          ) : (
            word
          )}
        </span>
      ))}
    </p>
  )
}

/** "Patronus, Editor-in-Chief · 28 October". A phone leaves the office out. */
function Credit({ article, byline, className }: { article: Article; byline: ResolvedByline | null; className?: string }) {
  const at = datelineOf(article)
  return (
    <p className={cn('text-[14px] text-(--story-quiet)', className)}>
      {byline ? (
        <>
          <strong className="font-bold text-(--story-ink)">{byline.name}</strong>
          {byline.title ? <span className="max-md:hidden">, {byline.title}</span> : null}
          {' · '}
        </>
      ) : null}
      <time className="whitespace-nowrap" dateTime={at}>
        {shortDate(at)}
      </time>
    </p>
  )
}

/** The headline, whose link covers the whole story. */
function Headline({ article, className }: { article: Article; className?: string }) {
  return (
    <h2 className={cn(HEADLINE, 'leading-[1.04] tracking-[calc(var(--headline-tight)*-0.015em)]', className)}>
      <Link
        className="transition-colors after:absolute after:inset-0 group-hover:text-(--accent-ink)"
        href={articleHref(article)}
      >
        {article.title}
      </Link>
    </h2>
  )
}

const EXCERPT = 'text-pretty font-story text-lg leading-[1.42] text-(--story-ink)'

export type StoryShape =
  /** In the column beside the lead, or in a row of two or three. */
  | 'column'
  /** In a row of four. */
  | 'narrow'
  /** First of three: across the page on a tablet, a column once there's room for three. */
  | 'first'
  /** Alone in its row: the picture on one side and the story on the other. */
  | 'wide'

/**
 * A story in a column, in a row or across the page. On a phone they are all
 * the same: the story, and its picture small beside it.
 */
export async function Story({
  article,
  shape = 'column',
  pictured = true,
  sizes = '(min-width: 1024px) 360px, (min-width: 768px) 45vw, 128px',
  eager = false,
  className,
}: {
  article: Article
  shape?: StoryShape
  /** Off: leave the picture out, whether or not it has one. */
  pictured?: boolean
  sizes?: string
  /** At the top of the page: its picture isn't left to load later. */
  eager?: boolean
  className?: string
}) {
  const image = pictured ? resolveImage(article.featuredImage, 'card') : null
  const byline = resolveByline(article)
  const worn = dress('times', await getArticleStyle(article))
  const wide = shape === 'wide'
  const face = isSigned(article) ? byline : null
  // Without a picture the words are the picture: larger, and more of them.
  const headline = cn(
    'mt-[5px]',
    worn.boxed ? '[--at:30px]' : '[--at:26px]',
    article.title.length > LONG_HEADLINE
      ? wide
        ? 'md:[--at:34px]'
        : 'md:[--at:27px]'
      : wide
        ? 'md:[--at:44px]'
      : image
        ? shape === 'narrow'
          ? 'md:[--at:26px]'
          : 'md:[--at:33px]'
        : shape === 'narrow'
          ? 'md:[--at:30px]'
          : worn.boxed
            ? 'md:[--at:33px]'
            : 'md:[--at:36px]',
  )
  const credit = <Credit article={article} byline={byline} className="mt-[11px]" />
  const excerpt = article.excerpt ? (
    <p
      className={cn(
        EXCERPT,
        'mt-2.5',
        image ? 'max-md:hidden md:line-clamp-5' : 'line-clamp-6 md:line-clamp-8',
        wide && 'md:text-xl md:leading-[1.45]',
      )}
    >
      <Teaser text={article.excerpt} />
    </p>
  ) : null

  return (
    <article
      {...worn.attrs}
      data-sheet={worn.boxed || undefined}
      className={cn(
        'group relative',
        worn.boxed && `${SHEET_CARD} p-[18px] pb-5 md:px-[22px] md:pb-[22px] md:pt-5`,
        className,
      )}
    >
      <div
        className={cn(
          'flex gap-x-5',
          wide
            ? image
              ? 'md:grid md:grid-cols-[7fr_5fr] md:gap-x-[30px]'
              : 'md:grid md:grid-cols-2 md:gap-x-[60px]'
            : shape === 'first' && image
              ? 'md:max-lg:grid md:max-lg:grid-cols-[7fr_5fr] md:max-lg:gap-x-[30px] lg:block'
              : 'md:block',
        )}
      >
        {image ? (
          <div className="order-last w-24 shrink-0 min-[380px]:w-32 md:order-none md:w-auto">
            <Image
              alt={image.alt}
              className={cn('aspect-square w-full bg-(--accent-wash) object-cover', wide ? 'md:aspect-[16/9]' : 'md:aspect-[3/2]')}
              height={image.height}
              loading={eager ? 'eager' : 'lazy'}
              sizes={wide ? '(min-width: 1024px) 670px, (min-width: 768px) 56vw, 128px' : sizes}
              src={image.url}
              width={image.width}
            />
          </div>
        ) : null}
        <div className={cn('min-w-0 flex-1', image && !wide && (shape === 'first' ? 'lg:mt-3.5' : 'md:mt-3.5'))}>
          <div className={cn(face && 'flex items-center justify-between gap-x-3')}>
            <Kicker article={article} className={worn.boxed ? 'text-[15px] md:text-[16px]' : 'text-[14px]'} worn={{ tag: worn.tag }} />
            {face ? <BylineAvatar byline={face} className="max-md:hidden" size={48} tone="times" /> : null}
            {face ? <BylineAvatar byline={face} className="md:hidden" size={40} tone="times" /> : null}
          </div>
          <Headline article={article} className={headline} />
          {wide && !image ? <div className="md:hidden">{excerpt}</div> : excerpt}
          {wide && !image ? <div className="md:hidden">{credit}</div> : credit}
        </div>
        {/* Across the page without a picture: the headline on one side, the words on the other. */}
        {wide && !image ? (
          <div className="max-md:hidden">
            {article.excerpt ? <p className={cn(EXCERPT, 'line-clamp-8 md:text-xl md:leading-[1.45]')}>{article.excerpt}</p> : null}
            {credit}
          </div>
        ) : null}
      </div>
    </article>
  )
}

/**
 * The lead. Beside a column of other stories it is drawn as wide as they
 * leave it; alone it takes the page, with its picture broader and its
 * headline larger. Without a picture the headline is the picture.
 */
export async function Lead({ article, alone }: { article: Article; alone: boolean }) {
  const image = resolveImage(article.featuredImage, 'hero')
  const byline = resolveByline(article)
  const worn = dress('times', await getArticleStyle(article))
  const at = datelineOf(article)
  const href = articleHref(article)
  const signed = isSigned(article)
  const read = (
    <Link
      className="whitespace-nowrap font-semibold text-(--accent-ink) underline underline-offset-[3px] transition-colors hover:text-(--story-ink)"
      href={href}
    >
      Read the story
    </Link>
  )
  return (
    <article {...worn.attrs} className={cn(worn.boxed && `${SHEET_CARD} p-[18px] md:px-[30px] md:pb-[30px] md:pt-6`)}>
      <Kicker article={article} className={worn.boxed ? 'text-[16px]' : 'text-[14px]'} worn={{ tag: worn.tag }} />
      <h2
        className={cn(
          HEADLINE,
          'mt-1 leading-[1.01] tracking-[calc(var(--headline-tight)*-0.022em)] [--at:38px] md:mt-2 md:leading-[0.99]',
          article.title.length > LONG_HEADLINE
            ? alone
              ? 'md:[--at:clamp(44px,4.9vw,62px)]'
              : 'md:[--at:clamp(42px,4vw,51px)]'
            : alone
              ? 'md:[--at:clamp(48px,6.6vw,84px)]'
              : 'md:[--at:clamp(48px,4.9vw,62px)]',
        )}
      >
        <Link className="transition-colors hover:text-(--accent-ink)" href={href}>
          {article.title}
        </Link>
      </h2>
      {image ? (
        <Image
          alt={image.alt}
          className={cn(
            'mt-6 aspect-[16/9] w-full bg-(--accent-wash) object-cover',
            alone && 'md:aspect-[2/1]',
            worn.boxed ? '-mx-[18px] w-[calc(100%+36px)] max-w-none md:mx-0 md:w-full' : '-mx-[18px] w-screen max-w-none md:mx-0 md:w-full',
          )}
          height={image.height}
          priority
          sizes={alone ? '(min-width: 1216px) 1168px, 100vw' : '(min-width: 1024px) 800px, 100vw'}
          src={image.url}
          width={image.width}
        />
      ) : null}
      <div className={cn('flex flex-col-reverse gap-x-[30px] gap-y-4 md:mt-5 md:flex-row', image ? 'mt-[17px]' : 'mt-4')}>
        <div className="flex shrink-0 items-center gap-[11px] text-[14px] leading-[1.4] md:w-[170px] md:items-start">
          {byline ? (
            <>
              <BylineAvatar byline={byline} className="md:hidden" size={32} tone="times" />
              <BylineAvatar byline={byline} className="max-md:hidden" size={signed && !image ? 64 : 40} tone="times" />
            </>
          ) : null}
          <p className="min-w-0 text-(--story-quiet)">
            {byline ? <strong className="font-bold text-(--story-ink) md:block">{byline.name}</strong> : null}
            {byline?.title ? <span className="max-md:hidden md:block">{byline.title}</span> : null}
            {byline ? <span className="md:hidden"> · </span> : null}
            <time className="whitespace-nowrap" dateTime={at}>
              <span className="md:hidden">{shortDate(at)}</span>
              <span className="max-md:hidden">{formatDate(at)}</span>
            </time>
          </p>
        </div>
        <p
          className={cn(
            'min-w-0 flex-1 text-pretty font-story text-[19px] leading-[1.44] text-(--story-ink) md:text-xl md:leading-[1.45]',
            alone && 'max-w-[760px] md:text-[22px]',
          )}
        >
          {article.excerpt ? (
            <>
              <Teaser text={cut(article.excerpt, 480)} />{' '}
            </>
          ) : null}
          {read}
        </p>
      </div>
    </article>
  )
}
