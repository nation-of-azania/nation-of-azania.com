import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { Find, Kinds } from '@/components/gazette/Finder'
import { By, KindLine, Mark, PAINT, Rows, titleSize } from '@/components/gazette/parts'
import { hasPicture, Picture } from '@/components/gazette/pictures'
import { Standing } from '@/components/gazette/Standing'
import { Digest } from '@/components/gazette/Digest'
import { Crest } from '@/components/site/Crest'
import { articleHref, resolveByline } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import { dress } from '@/components/styles'
import { typesOf } from '@/contexts/designs'
import { digestOf } from '@/gazette/body'
import { numberOf, standingOf } from '@/gazette/record'
import { countTypes } from '@/gazette/register'
import { FRONT_LIST } from '@/lib/gazette'
import { archiveHref, articleStyle, getSiteTree, type NavLink, type SiteTree } from '@/lib/site'
import type { Article, Context } from '@/payload-types'

import type { HomeProps } from '../types'

/** Who Azania is, on yellow: the first thing a stranger reads. Fixed words, approved with the design. */
function Welcome({ about }: { about: NavLink | undefined }) {
  return (
    <section aria-label="Azania" className="gz-row gz-paper gz-yellow gz-welcome">
      <div className="gz-side">
        <Crest />
      </div>
      <div className="gz-main">
        <div className="gz-cols">
          <p className="gz-creed">
            Azania is a nation in the heart of southern Africa, founded by Condorians and Canadians who were driven from
            their homes and started again together.
          </p>
          <div className="gz-invitation">
            <p>
              Builders and traders of good standing are always welcome. To settle here, speak with any resident.
            </p>
            {about ? (
              <Link className="gz-link gz-strong gz-tap" href={about.href}>
                {about.label}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

/** The newest entry, with as much of its text as a front has room for. */
function Lead({ entry, tree, aside }: { entry: Article; tree: SiteTree; aside: ReactNode }) {
  const style = articleStyle(tree, entry)
  const worn = dress('gazette', style)
  const byline = resolveByline(entry)
  const digest = digestOf(entry.content, entry.type === 'decree')
  return (
    <article className={cn('gz-paper', PAINT[standingOf(entry)], titleSize(entry.title), worn.wears && 'gz-styled gz-listed')} style={worn.attrs.style}>
      <div className="gz-row gz-head gz-lead">
        <Mark entry={numberOf(entry)} />
        <KindLine entry={entry} worn={worn} />
        <h1 className="gz-title">
          <Link href={articleHref(entry)}>{entry.title}</Link>
        </h1>
        <div className="gz-main">
          {entry.excerpt ? <p className="gz-excerpt">{entry.excerpt}</p> : null}
          <div className="gz-cols gz-lead-cols">
            <div>
              {hasPicture(entry.featuredImage) ? (
                <Link aria-hidden="true" className="gz-shot" href={articleHref(entry)} tabIndex={-1}>
                  <Picture className="gz-picture" first media={entry.featuredImage} sizes="(min-width: 1000px) 616px, 82vw" />
                </Link>
              ) : null}
              <Digest digest={digest} entry={entry} style={style} />
            </div>
            <div className="gz-margin">
              {byline ? <By byline={byline} /> : null}
              {aside}
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

/** An earlier entry while there are only a few: its title, its summary and who gave it. */
function Brief({ entry, tree }: { entry: Article; tree: SiteTree }) {
  const style = articleStyle(tree, entry)
  const worn = dress('gazette', style)
  const byline = resolveByline(entry)
  return (
    <article className={cn('gz-paper', PAINT[standingOf(entry)], titleSize(entry.title), worn.wears && 'gz-styled gz-listed')} style={worn.attrs.style}>
      <div className="gz-row gz-head gz-brief">
        <Mark entry={numberOf(entry)} small />
        <KindLine entry={entry} worn={worn} />
        <h2 className="gz-title gz-second">
          <Link href={articleHref(entry)}>{entry.title}</Link>
        </h2>
        <div className="gz-main">
          <div className="gz-cols">
            {entry.excerpt ? (
              <p className="gz-excerpt">{entry.excerpt}</p>
            ) : (
              <Digest digest={digestOf(entry.content, entry.type === 'decree')} entry={entry} opening style={style} />
            )}
            {byline ? <By byline={byline} /> : null}
          </div>
        </div>
      </div>
    </article>
  )
}

/** Nothing has been published yet. */
function Unwritten({ aside }: { aside: ReactNode }) {
  return (
    <section className="gz-paper gz-blue">
      <div className="gz-row gz-head gz-lead">
        <h1 className="gz-title">The record is open</h1>
        <div className="gz-main">
          <p className="gz-excerpt">Nothing has been entered into it yet. The first entry will be No. 1.</p>
          <div className="gz-cols gz-lead-cols">
            <div className="gz-margin">{aside}</div>
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * The Gazette's front: who Azania is, the newest entry with its text, what
 * is in force beside it, and the entries before it, in full while there are
 * two of them, as a list from the third on.
 */
export async function Home({ top, pages, sanctions = [], record }: HomeProps) {
  const tree = await getSiteTree()
  const { entries = [], lead = null, briefs = [], inForce = [], kept = [] } = record ?? {}
  const earlier = briefs.length || !lead ? [] : entries.filter((entry) => entry.id !== lead.id)
  const listed = briefs.map((entry) => entry.id)
  const standing = (
    <Standing
      also={Boolean(lead && standingOf(lead) === 'in-force')}
      decrees={inForce.filter((entry) => !listed.includes(entry.id))}
      kept={kept.filter((entry) => !listed.includes(entry.id))}
      lists={sanctions}
      top={top}
    />
  )
  return (
    <>
      <Welcome about={pages.find((page) => page.href.endsWith('/about')) ?? pages[0]} />
      {lead ? <Lead aside={standing} entry={lead} tree={tree} /> : <Unwritten aside={standing} />}
      {briefs.map((entry) => (
        <Brief entry={entry} key={entry.id} tree={tree} />
      ))}
      {earlier.length ? <Earlier entries={earlier} of={entries} top={top} tree={tree} /> : null}
    </>
  )
}

function Earlier({ entries, of, top, tree }: { entries: NonNullable<HomeProps['record']>['entries']; of: typeof entries; top: Context; tree: SiteTree }) {
  return (
    <section aria-labelledby="earlier" className="gz-paper gz-blue">
      <div className="gz-row gz-tools">
        <div className="gz-main">
          <div className="gz-cols">
            <h2 className="gz-h2" id="earlier">
              Earlier entries
            </h2>
            <Find top={top} />
          </div>
          <Kinds counts={countTypes(of, typesOf('gazette'))} top={top} total={of.length} />
        </div>
      </div>
      <Rows entries={entries.slice(0, FRONT_LIST)} home={top.name} level={3} tree={tree} />
      <div className="gz-row gz-foot">
        <p className="gz-main">
          <Link className="gz-link gz-strong" href={archiveHref(top)}>
            The whole register
          </Link>
        </p>
      </div>
    </section>
  )
}
