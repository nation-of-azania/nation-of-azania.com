import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { PreviewTools } from '@/components/PreviewTools'
import { RichText } from '@/components/RichText'
import { ArticleLocations } from '@/components/site/ArticleLocations'
import { formatDate, kickerOf, resolveImage } from '@/components/site/format'
import { inkVars } from '@/components/underground/inks'
import { Fold, Kind } from '@/components/underground/Marks'
import { ShowThrough } from '@/components/underground/OtherSide'
import { PassItOn } from '@/components/underground/PassItOn'
import css from '@/components/underground/press.module.css'
import { sheetOf, SHEETS } from '@/components/underground/sheets'
import { Signature } from '@/components/underground/Signature'
import { archiveHref, contextHref } from '@/lib/site'

import type { ArticleProps } from '../types'

/** The measure running text is typed to: about 65 characters of Courier Prime. */
const COLUMN = 'max-w-[42rem]'

const headlineSize = (title: string) =>
  title.length <= 32
    ? 'text-6xl md:text-8xl'
    : title.length <= 64
      ? 'text-5xl md:text-7xl'
      : 'text-4xl md:text-6xl'

/**
 * One piece off the board, in the hand: the page takes the stock its type is
 * printed on (`data-sheet`, press.module.css). A leaflet starts at the left
 * like anything typed in a hurry, a leak's headline is the carbon copy's own
 * typewriting, and a manifesto is centred and in capitals, its demands
 * numbered in stencil. A story, a worry or a small ad, which most readers
 * have read on the board already, is just its words, set larger. One nobody
 * signed says so where the name would be. At the foot, the journalist's old
 * end mark, and the one thing asked of the reader.
 */
export function Article({ article, chain, draft }: ArticleProps) {
  const top = chain[0]
  const { section, type } = kickerOf(article)
  const hero = resolveImage(article.featuredImage, 'hero')
  const dateTime = article.publishedAt ?? article.createdAt
  const date = formatDate(dateTime)
  const sheet = sheetOf(article)
  const manifesto = sheet === 'manifesto'
  const { short } = SHEETS[sheet]

  return (
    <article
      data-sheet={sheet}
      style={inkVars(chain[chain.length - 1])}
      className="relative isolate mx-auto max-w-5xl px-4 pt-6 sm:px-6 md:pt-8"
    >
      {draft ? <PreviewTools /> : null}
      <header className={cn('relative', manifesto && 'text-center')}>
        <p
          className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px]',
            manifesto && 'justify-center',
          )}
        >
          <Kind className="text-xl">{type}</Kind>
          {section ? (
            <Link
              href={contextHref(section)}
              className="font-bold underline underline-offset-4 hover:decoration-2"
            >
              {section.name}
            </Link>
          ) : null}
          {date ? <time dateTime={dateTime}>{date}</time> : null}
        </p>
        <h1
          className={cn(
            'mt-5 text-balance text-aniline-700',
            sheet === 'leak'
              ? cn(
                  'max-w-4xl text-3xl font-bold leading-tight md:text-5xl md:leading-[1.15]',
                  css.typed,
                )
              : cn(
                  'font-stencil font-extrabold leading-[0.92]',
                  headlineSize(article.title),
                  css.overprint,
                  css.worn,
                ),
            manifesto && 'uppercase',
          )}
        >
          {article.title}
        </h1>
        {article.excerpt ? (
          <p
            className={cn(
              'mt-6 text-lg font-bold leading-relaxed md:text-xl md:leading-relaxed',
              COLUMN,
              manifesto && 'mx-auto',
            )}
          >
            {article.excerpt}
          </p>
        ) : null}
        <div
          className={cn(
            'mt-7 flex flex-wrap items-center gap-x-10 gap-y-6',
            manifesto ? 'justify-center text-left' : 'justify-between',
          )}
        >
          <Signature article={article} />
          <p className={cn('font-stencil text-2xl font-extrabold leading-none', css.stamp)}>
            {SHEETS[sheet].stamp}
          </p>
        </div>
      </header>

      <Fold className="-mx-[50vw] mt-8" />

      {hero ? (
        // A tall picture keeps to the text's column, so it doesn't fill the screen by itself.
        <figure
          className={cn('mt-8', hero.height * 1.6 > hero.width && COLUMN, manifesto && 'mx-auto')}
        >
          <div className={css.photo}>
            <Image
              src={hero.url}
              alt={hero.alt}
              width={hero.width}
              height={hero.height}
              sizes="(min-width: 1024px) 980px, 92vw"
              priority
              className="w-full"
            />
          </div>
          {hero.alt ? (
            <figcaption className="mt-2.5 text-[15px] leading-normal">{hero.alt}</figcaption>
          ) : null}
        </figure>
      ) : null}

      <div className="relative">
        {/* In the margin a wide screen leaves, where nothing is printed on this side. */}
        {manifesto || short ? null : (
          <ShowThrough className="bottom-0 right-0 top-24 hidden w-60 xl:block" />
        )}
        <RichText
          data={article.content}
          tone="underground"
          className={cn(
            'mt-10',
            COLUMN,
            short ? 'text-xl leading-[1.6]' : cn('text-[17px] leading-[1.7]', css.opening),
            manifesto &&
              'mx-auto [&_ol.list-number>li]:pl-2 [&_ol.list-number>li::marker]:text-3xl',
          )}
        />
        {short ? null : (
          <p aria-hidden="true" className={cn('mt-10 text-center', COLUMN, manifesto && 'mx-auto')}>
            – 30 –
          </p>
        )}
        <ArticleLocations article={article} className={cn('mt-10', COLUMN)} tone="underground" />
      </div>

      <Fold className="-mx-[50vw] mt-10" />

      <footer className="mt-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div>
          <p className="font-stencil text-4xl font-extrabold leading-none text-aniline-700">
            Read it? Pass it on.
          </p>
          <p className="mt-2">Paper goes off if it sits still.</p>
          <PassItOn className="mt-4 bg-aniline-700 px-4 py-2.5 font-bold text-white transition-colors hover:bg-aniline-900" />
        </div>
        <p className="flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
          {section ? (
            <Link
              href={contextHref(section)}
              className="underline underline-offset-4 hover:decoration-2"
            >
              {section.name}
            </Link>
          ) : null}
          {top ? (
            <>
              <Link
                href={contextHref(top)}
                className="underline underline-offset-4 hover:decoration-2"
              >
                Back to the board
              </Link>
              <Link
                href={archiveHref(top)}
                prefetch={false}
                className="underline underline-offset-4 hover:decoration-2"
              >
                Back issues
              </Link>
            </>
          ) : null}
        </p>
      </footer>
    </article>
  )
}
