import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { AzeegleWordmark } from '@/components/azeegle/Wordmark'
import {
  articleHref,
  contextOf,
  formatDate,
  kickerOf,
  resolveImage,
} from '@/components/site/format'
import type { Article } from '@/payload-types'

import { inkVars } from './inks'
import { lay, tornOff } from './lay'
import { Kind } from './Marks'
import css from './press.module.css'
import { sheetOf, SHEETS } from './sheets'
import { Credit } from './Signature'
import { wordsOf } from './words'

/**
 * One thing on the board. A leaflet, a leak or a manifesto shows its headline
 * and is taken down to be read: the whole of it is a link. A story, a worry
 * or a small ad is read where it hangs, so its words are there in full, free
 * to be selected, and only its title leads to its own page.
 */

const TITLE = 'font-stencil font-extrabold text-aniline-700'
const TITLE_LINK =
  'decoration-(--accent) decoration-4 underline-offset-4 hover:underline group-hover:underline'

/** The section a piece belongs to, unless that is the board it hangs on. */
const sectionOf = (article: Article, here: number) => {
  const { section } = kickerOf(article)
  return section && contextOf(article)?.id !== here ? section : null
}

/** The type, the section and the date, along the top of a sheet. */
export function Kicker({
  article,
  here,
  className,
}: {
  article: Article
  here: number
  className?: string
}) {
  const { type } = kickerOf(article)
  const section = sectionOf(article, here)
  const dateTime = article.publishedAt ?? article.createdAt
  const date = formatDate(dateTime)
  return (
    <p className={cn('flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]', className)}>
      <Kind>{type}</Kind>
      {section ? <span className="font-bold">{section.name}</span> : null}
      {date ? <time dateTime={dateTime}>{date}</time> : null}
    </p>
  )
}

/** What a long piece says it wants done with it, in place of "read more". */
export const Unfold = ({ children }: { children: ReactNode }) => (
  <span className="font-bold underline decoration-(--accent) decoration-4 underline-offset-4 group-hover:bg-(--accent)">
    {children}
  </span>
)

const longTitle = (title: string) =>
  title.length <= 26 ? 'text-[2.75rem]' : title.length <= 52 ? 'text-4xl' : 'text-3xl'

function Long({ article, here }: { article: Article; here: number }) {
  const sheet = sheetOf(article)
  const image = resolveImage(article.featuredImage, 'card')
  return (
    <article
      data-stock={sheet}
      style={{ ...inkVars(contextOf(article)), ...lay(article.id) }}
      className={cn(
        'group p-5 pt-6',
        css.paper,
        sheet === 'leaflet' && css.crease,
        sheet === 'leak' && css.carbon,
        sheet === 'manifesto' && 'text-center',
      )}
    >
      <span aria-hidden="true" className={css.pin} />
      {image ? (
        <div className={cn('mb-4', css.photo)}>
          <Image
            src={image.url}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes="(min-width: 1024px) 330px, (min-width: 640px) 45vw, 84vw"
            className="aspect-[4/3] w-full object-cover"
          />
        </div>
      ) : null}
      <Kicker
        article={article}
        here={here}
        className={sheet === 'manifesto' ? 'justify-center' : undefined}
      />
      <h2
        className={cn(
          'mt-3 text-balance',
          sheet === 'leak'
            ? cn('text-2xl font-bold leading-tight text-aniline-700', css.typed)
            : cn('leading-[0.96]', TITLE, longTitle(article.title)),
          sheet === 'manifesto' && cn('uppercase', css.overprint),
        )}
      >
        <Link
          href={articleHref(article)}
          className={cn(TITLE_LINK, 'after:absolute after:inset-0')}
        >
          {article.title}
        </Link>
      </h2>
      {article.excerpt ? (
        <p className="mt-3 line-clamp-5 text-[15px] leading-normal">{article.excerpt}</p>
      ) : null}
      <p className="mt-3 text-[15px]">
        <Unfold>{SHEETS[sheet].more}</Unfold>
      </p>
      <Credit article={article} className="mt-4" />
    </article>
  )
}

/** The receipt a worry is written on the back of, showing through. */
function Receipt() {
  return (
    <div
      aria-hidden="true"
      data-nosnippet
      className={cn('mt-2 font-body text-[12px] leading-snug', css.through)}
    >
      <AzeegleWordmark plain className="mx-auto mb-1.5 h-4 w-auto" />
      {[
        ['1 good morning', '0.00'],
        ['1 smile, compulsory', '2.00'],
        ['1 worry, returned', 'no refund'],
      ].map(([item, price]) => (
        <p key={item} className="flex justify-between gap-4">
          <span>{item}</span>
          <span>{price}</span>
        </p>
      ))}
    </div>
  )
}

const TABS = 8

function Tabs({ id }: { id: number }) {
  const gone = tornOff(id, TABS)
  return (
    <div aria-hidden="true" data-nosnippet className={cn('select-none', css.tabs)}>
      {Array.from({ length: TABS }, (_, index) => (
        <span key={index} className={gone.has(index) ? css.gone : undefined}>
          You know where
        </span>
      ))}
    </div>
  )
}

const SIDES = ['mx-auto', 'ml-auto', 'mr-auto']

function Short({ article, here }: { article: Article; here: number }) {
  const sheet = sheetOf(article)
  const { type } = kickerOf(article)
  const section = sectionOf(article, here)
  const { paragraphs, more } = wordsOf(article)
  const image = resolveImage(article.featuredImage, 'card')
  const dateTime = article.publishedAt ?? article.createdAt
  const date = formatDate(dateTime)
  const ad = sheet === 'small-ad'
  const worry = sheet === 'worry'
  return (
    <div
      style={{ ...inkVars(contextOf(article)), ...lay(article.id) }}
      className={worry ? cn('max-w-[19.5rem]', SIDES[article.id % SIDES.length]) : undefined}
    >
      <article
        data-stock={sheet}
        className={cn(
          'p-5 pt-6',
          css.paper,
          sheet === 'story' && cn('pb-9', css.squared),
          worry && cn('pb-7', css.till),
        )}
      >
        <span aria-hidden="true" className={sheet === 'story' ? css.tape : css.pin} />
        <p className="text-[13px]">
          <span className="font-bold">{type}</span>
          {section ? `, ${section.name}` : null}
          {date ? (
            <>
              {', '}
              <time dateTime={dateTime}>{date}</time>
            </>
          ) : null}
        </p>
        <h2
          className={cn(
            'mt-2 text-balance leading-none',
            TITLE,
            ad ? 'text-[2.1rem]' : 'text-[1.7rem]',
          )}
        >
          <Link href={articleHref(article)} className={TITLE_LINK}>
            {article.title}
          </Link>
        </h2>
        {image ? (
          <div className={cn('mt-3', css.photo)}>
            <Image
              src={image.url}
              alt={image.alt}
              width={image.width}
              height={image.height}
              sizes="(min-width: 1024px) 330px, (min-width: 640px) 45vw, 84vw"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        ) : null}
        <div className="mt-3 space-y-3 text-[15px] leading-[1.55]">
          {paragraphs.map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </div>
        {more ? (
          <p className="mt-3 text-[15px]">
            <Link
              href={articleHref(article)}
              aria-label={`${SHEETS[sheet].more}: ${article.title}`}
              className="font-bold underline decoration-(--accent) decoration-4 underline-offset-4 hover:bg-(--accent)"
            >
              {SHEETS[sheet].more}
            </Link>
          </p>
        ) : null}
        <Credit article={article} className="mt-4" />
        {worry ? <Receipt /> : null}
      </article>
      {ad ? <Tabs id={article.id} /> : null}
    </div>
  )
}

export function Piece({ article, here }: { article: Article; here: number }) {
  return SHEETS[sheetOf(article)].short ? (
    <Short article={article} here={here} />
  ) : (
    <Long article={article} here={here} />
  )
}
