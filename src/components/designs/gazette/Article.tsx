import { cn } from '@/blocks/components/shared'
import { By, EntryRow, Face, KindLine, Mark, PAINT, titleSize } from '@/components/gazette/parts'
import { hasPicture, Picture } from '@/components/gazette/pictures'
import { Quoting } from '@/components/gazette/Quoting'
import { Text } from '@/components/gazette/Text'
import { PreviewTools } from '@/components/PreviewTools'
import { locationChips } from '@/components/site/ArticleLocations'
import { Crest } from '@/components/site/Crest'
import { formatDate, isStateDocument, resolveByline, type ResolvedByline } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import { dress } from '@/components/styles'
import { piecesOf } from '@/gazette/body'
import { numberOf, standingOf } from '@/gazette/record'
import { enteredAt, yearOf } from '@/gazette/register'
import { archiveHref, getSiteTree } from '@/lib/site'
import type { Article as Entry } from '@/payload-types'

import type { ArticleProps } from '../types'

/** The places an entry is about, on Azeegle Maps. */
function Places({ entry }: { entry: Entry }) {
  const chips = locationChips(entry)
  if (chips.length === 0) return null
  return (
    <section aria-labelledby="on-the-map" className="gz-row gz-ruled">
      <div className="gz-main">
        <div className="gz-rule">
          <h2 className="gz-h3" id="on-the-map">
            On the map
          </h2>
          <ul className="gz-places">
            {chips.map((chip) => (
              <li key={chip.key}>
                <Link className="gz-link" href={chip.href}>
                  {chip.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/** Whose hand a document of state is given under, beside the crest, and when it entered the record. */
function Hand({ entry, byline }: { entry: Entry; byline: ResolvedByline | null }) {
  const draft = standingOf(entry) === 'draft'
  const at = enteredAt(entry)
  return (
    <section aria-label="Signature" className="gz-row gz-hand">
      {/* A draft isn't sealed. */}
      <div className="gz-side">{draft ? null : <Crest />}</div>
      <div className="gz-main">
        <div className="gz-rule">
          {byline ? (
            <>
              <p>{entry.type === 'decree' ? 'Given under the hand of' : 'Issued by'}</p>
              <div className="gz-signature">
                <Face byline={byline} size={64} />
                <div>
                  <strong>{byline.name}</strong>
                  {byline.title}
                </div>
              </div>
            </>
          ) : null}
          <p>
            {draft ? (
              'Not yet entered into the record.'
            ) : (
              <>
                Entered into the record on{' '}
                <time className="gz-date" dateTime={at}>
                  {formatDate(at)}
                </time>
                .
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  )
}

/**
 * An entry of the Gazette, any type of it: its number on the painted strip,
 * its title, and its text along the strip (src/components/gazette/Text.tsx).
 * A document of state closes with the hand it is given under; anything else
 * is signed at its head, like a piece of writing. Below, on orange again,
 * how to quote it and the entry before it. An entry in a style has the style's
 * paper beside the Government's strip.
 */
export async function Article({ article, chain, style, draft, neighbour }: ArticleProps) {
  const tree = await getSiteTree()
  const top = chain[0]
  const number = numberOf(article)
  const byline = resolveByline(article)
  const formal = isStateDocument(article)
  const decree = article.type === 'decree'
  const worn = dress('gazette', style)
  const paragraphs = decree ? piecesOf(article.content, true).filter((piece) => piece.kind === 'paragraph').length : 0

  return (
    <div className={cn('gz-paper gz-orange gz-fill', worn.wears && 'gz-styled')} style={worn.attrs.style}>
      {draft ? <PreviewTools /> : null}
      <article className={cn('gz-paper', PAINT[standingOf(article)], titleSize(article.title))}>
        <header className="gz-row gz-head">
          <Mark entry={number} />
          <KindLine entry={article} worn={worn} />
          <h1 className="gz-title">{article.title}</h1>
          <div className="gz-main gz-opening">
            {article.excerpt ? <p className="gz-excerpt">{article.excerpt}</p> : null}
            {byline && !formal ? <By byline={byline} /> : null}
            {hasPicture(article.featuredImage) ? (
              <figure className="gz-figure gz-hero">
                <Picture className="gz-picture" first media={article.featuredImage} sizes="(min-width: 1064px) 960px, 82vw" />
              </figure>
            ) : null}
          </div>
        </header>
        <Text content={article.content} decree={decree} entry={number} style={style} />
        <Places entry={article} />
        <Hand byline={formal ? byline : null} entry={article} />
      </article>
      {number ? <Quoting entry={article} number={number} paragraphs={paragraphs} /> : null}
      {top ? (
        <nav aria-label="Register" className="gz-paper gz-orange">
          {neighbour ? (
            <>
              <div className="gz-row">
                <p className="gz-year">{yearOf(neighbour)}</p>
              </div>
              <ul className="gz-entries">
                <EntryRow entry={neighbour} heading="h2" home={top.name} tree={tree} />
              </ul>
            </>
          ) : null}
          <div className="gz-row gz-foot">
            <p className="gz-main">
              <Link className="gz-link gz-strong gz-tap" href={archiveHref(top)}>
                The whole register
              </Link>
            </p>
          </div>
        </nav>
      ) : null}
    </div>
  )
}
