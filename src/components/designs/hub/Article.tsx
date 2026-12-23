import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { COLUMN, datelineOf, H1, Kind, TEXT_LINK } from '@/components/news/parts'
import { Stamp } from '@/components/news/Stamp'
import { PreviewTools } from '@/components/PreviewTools'
import { RichText } from '@/components/RichText'
import { locationChips } from '@/components/site/ArticleLocations'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { formatDate, resolveByline, resolveImage, typeLabel } from '@/components/site/format'
import { firmOf } from '@/lib/press'
import { contextHref } from '@/lib/site'
import { WHO_MAY_WRITE } from '@/press/words'

import type { ArticleProps } from '../types'

/**
 * An article in a branch of Azeegle News. The page is Azeegle's and the
 * words are a firm's: which branch, what kind of text, the headline, who
 * wrote it and for which firm, under which licence. One thing on it is
 * the Government's, and looks it: the stamp of the firm's licence, which
 * is all the Government decided. Nobody read the article first, and under
 * the text that is said in a sentence, with whom the article speaks for,
 * which is the firm and nobody else, and what the firm confirmed to
 * Azeegle when it published. A firm whose licence is suspended is said to
 * be so before the headline. A draft shows the outline where the stamp
 * will go.
 */
export async function Article({ article, chain, draft }: ArticleProps) {
  const top = chain[0]
  const branch = chain[1]
  const firm = await firmOf(article)
  const byline = resolveByline(article)
  const hero = resolveImage(article.featuredImage, 'hero')
  const at = datelineOf(article)
  const published = article._status === 'published' && article.publishedAt ? article.publishedAt : null
  const excerpt = article.excerpt?.trim()
  const places = locationChips(article)
  const speaker = firm?.name ?? 'the firm that wrote it'

  return (
    <article className={cn(COLUMN, 'max-w-4xl pb-16 pt-6 md:pb-24 md:pt-10')}>
      {draft ? <PreviewTools /> : null}
      <div className="rounded-3xl bg-white px-5 pb-10 pt-6 shadow-[0_1px_2px_rgba(11,42,64,0.1)] md:px-12 md:pb-14 md:pt-10">
        {firm?.suspendedAt ? (
          <p className="mb-6 border-l-4 border-stamp-stop bg-azeegle-haze px-4 py-3 text-[16px] leading-normal" role="note">
            <strong className="font-bold text-stamp-stop">This firm’s licence is suspended</strong>, since{' '}
            <time dateTime={firm.suspendedAt}>{formatDate(firm.suspendedAt)}</time>. Nothing new appears from it. This
            article was published before that, and stays.
          </p>
        ) : null}

        <header>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px] font-bold">
            {branch ? (
              <Link className="rounded-full" href={contextHref(branch)} prefetch={false}>
                <Kind kind="branch">{branch.name} branch</Kind>
              </Link>
            ) : null}
            <span>{typeLabel(article)}</span>
          </p>
          <h1
            className={cn(
              H1,
              'mt-4 text-balance [overflow-wrap:anywhere]',
              article.title.length > 90 ? 'text-[clamp(1.75rem,4vw,2.75rem)]' : 'text-[clamp(2.125rem,5vw,3.5rem)]',
            )}
          >
            {article.title}
          </h1>
          {excerpt ? <p className="mt-4 text-[20px] leading-[1.45] md:text-[22px]">{excerpt}</p> : null}

          <div className="mt-7 flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t border-azeegle-sky pt-6">
            <div className="flex min-w-0 items-center gap-3">
              {byline ? <BylineAvatar byline={byline} className="rounded-full" size={48} tone="hub" /> : null}
              <p className="min-w-0 text-[15px] leading-[1.45] text-azeegle-mute [overflow-wrap:anywhere]">
                {byline ? (
                  <span className="block text-azeegle-ink">
                    By <strong className="font-bold">{byline.name}</strong>
                    {byline.title && byline.title !== firm?.name ? `, ${byline.title}` : null}
                  </span>
                ) : null}
                {firm ? (
                  <span className="block">
                    <strong className="font-bold text-azeegle-ink">{firm.name}</strong>, a press firm from {firm.home}
                    {/* Whose the paper is, where it is introduced; who owns that company is one page on. */}
                    {firm.owner ? (
                      <>
                        , owned by{' '}
                        <Link className={TEXT_LINK} href={firm.owner.href} prefetch={false}>
                          {firm.owner.name}
                        </Link>
                      </>
                    ) : null}
                  </span>
                ) : null}
                <time className="block" dateTime={at}>
                  {formatDate(at)}
                </time>
              </p>
            </div>
            <div className="pr-1">
              {published ? (
                <Stamp tilt={-4} title="Licensed press">
                  <p>Government of Azania</p>
                  <p>{firm?.number ? `Licence No. ${firm.number}` : 'Licence on file'}</p>
                  <p>Unread by Azeegle. So far.</p>
                </Stamp>
              ) : (
                <Stamp ink="blank" tilt={-4} title="Not yet published">
                  <p>A draft, as its writer left it</p>
                </Stamp>
              )}
            </div>
          </div>
        </header>

        {hero ? (
          <figure className="mt-8">
            <Image
              alt={hero.alt}
              className="max-h-[560px] w-full rounded-2xl bg-azeegle-haze object-cover"
              height={hero.height}
              priority
              sizes="(min-width: 900px) 800px, 100vw"
              src={hero.url}
              width={hero.width}
            />
            {hero.alt ? <figcaption className="mt-[9px] text-[14px] text-azeegle-mute">{hero.alt}</figcaption> : null}
          </figure>
        ) : null}

        <div className="mt-8 max-w-[680px]">
          <RichText data={article.content} tone="hub" />

          {places.length > 0 ? (
            <aside aria-label="In this article" className="mt-10 border-t border-azeegle-sky pt-4 text-[15px]">
              <p className="font-bold">In this article</p>
              <ul className="mt-1 flex flex-wrap gap-x-5">
                {places.map((place) => (
                  <li key={place.key}>
                    <Link className={cn(TEXT_LINK, 'inline-block py-[3px] font-normal')} href={place.href}>
                      {place.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          ) : null}
        </div>

        <aside aria-label="About this article" className="mt-12 rounded-2xl bg-azeegle-haze px-5 py-5 md:px-7 md:py-6">
          <p className="font-azeegle text-[1.25rem] font-medium leading-snug">
            This article speaks for {speaker}, and for nobody else.
          </p>
          <p className="mt-2 max-w-[42rem] text-[16px] leading-relaxed">
            Not for Azania, not for Azeegle{firm ? `, and not for ${firm.home}` : ''}.{' '}
            {published ? (
              <>
                {firm?.name ?? 'The firm'} published it here itself on <time dateTime={published}>{formatDate(published)}</time>
                {firm?.number ? `, under licence No. ${firm.number} from the Government of Azania` : ', under a licence from the Government of Azania'}. Nobody read it first.
                Azeegle keeps the house, and has the firm’s word that nothing in it is negative about Azeegle directly. That was all we asked.
              </>
            ) : (
              'It has not been published.'
            )}
          </p>
          <p className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-[15px]">
            {branch ? (
              <Link className={cn(TEXT_LINK, '[overflow-wrap:anywhere]')} href={contextHref(branch)} prefetch={false}>
                More from the {branch.name} branch
              </Link>
            ) : null}
            {top ? (
              <Link className={TEXT_LINK} href={`${contextHref(top)}/${WHO_MAY_WRITE.slug}`} prefetch={false}>
                Who may write in Azania
              </Link>
            ) : null}
          </p>
        </aside>
      </div>
    </article>
  )
}
