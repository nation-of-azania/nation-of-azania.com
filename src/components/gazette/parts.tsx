import type { CSSProperties, ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { Link } from '@/components/site/Link'
import {
  articleHref,
  bylineInitials,
  contextOf,
  formatDate,
  sectionOf,
  typeLabel,
  type ResolvedByline,
} from '@/components/site/format'
import { dress, type Dress } from '@/components/styles'
import { numberOf, standingOf, type EntryNumber, type Standing } from '@/gazette/record'
import { byYear, enteredAt, type RegisterEntry } from '@/gazette/register'
import { articleStyle, contextHref, type SiteTree } from '@/lib/site'
import type { Article } from '@/payload-types'

/**
 * The parts every page of the Gazette is put together from: the number on
 * the strip, the line over a title, a byline, the rows of a list. Server
 * components; their look is gazette.css.
 */

/** The strip's paint for each way an entry can stand. */
export const PAINT: Record<Standing, string> = {
  'in-force': 'gz-red',
  'on-record': 'gz-blue',
  withdrawn: 'gz-blue gz-over',
  draft: 'gz-unpainted',
}

/**
 * The white to the right of each figure in Encode Sans at 800, in em, at its
 * widest and at its narrowest: taken back, so that a figure's ink ends on
 * the strip's margin whatever its last digit.
 */
const BEARING = {
  wide: [0.05, 0.077, 0.029, 0.036, 0.018, 0.03, 0.033, 0.029, 0.048, 0.055],
  narrow: [0.035, 0.056, 0.022, 0.021, 0.013, 0.016, 0.019, 0.029, 0.03, 0.039],
}

const bearing = (number: number, narrow: boolean): string => String(BEARING[narrow ? 'narrow' : 'wide'][number % 10])

/** How large a number of one, two, three or four figures is set beside a single one. */
const SIZE = [1, 1, 0.715, 0.477, 0.36]

/** The number on the strip, "No." over it and its year under it, read as one: No. 2, 2026. Without one, the line it will be written on. */
export function Mark({ entry, small = false }: { entry: EntryNumber | null; small?: boolean }) {
  if (!entry) {
    return (
      <p className={cn('gz-mark', small && 'gz-small')}>
        <span className="gz-mark-no">No.</span>
        <span aria-hidden="true" className="gz-mark-blank" />
        <span className="gz-mark-year gz-mark-draft">Draft</span>
      </p>
    )
  }
  const figures = String(entry.number).length
  const style = {
    '--rsb': bearing(entry.number, figures > 1),
    '--of': SIZE[Math.min(figures, 4)],
  } as CSSProperties
  return (
    <p className={cn('gz-mark', small && 'gz-small', figures > 1 && 'gz-narrow')} style={style}>
      <span className="gz-mark-no">No.</span> <span className="gz-mark-figure">{entry.number}</span>{' '}
      <span className="gz-mark-year">{entry.year}</span>
    </p>
  )
}

/** Titles that run on are set smaller (gazette.css). */
export const titleSize = (title: string): string | false =>
  title.length > 110 ? 'gz-longer' : title.length > 64 && 'gz-long'

const When = ({ at }: { at: string }) => <time dateTime={at}>{formatDate(at)}</time>

/** How an entry stands, in words and colour: "In force since …", "Withdrawn on …", its date, or that it is a draft. */
export function StandingLine({ entry }: { entry: Parameters<typeof standingOf>[0] & Pick<Article, 'publishedAt' | 'createdAt' | 'withdrawnOn'> }) {
  switch (standingOf(entry)) {
    case 'draft':
      return <span>Draft, not in the record</span>
    case 'in-force':
      return (
        <span className="gz-force">
          In force since <When at={enteredAt(entry)} />
        </span>
      )
    case 'withdrawn':
      return (
        <span className="gz-withdrawn">
          Withdrawn on <When at={entry.withdrawnOn!} />
        </span>
      )
    default:
      return <When at={enteredAt(entry)} />
  }
}

/** The office an entry comes from, in its own style where it has one: GirlieTown, with its blossom. */
export function Office({ entry, worn }: { entry: Pick<Article, 'context'>; worn: Dress }) {
  const office = sectionOf(entry)
  if (!office) return null
  const { Mark: Sign } = worn
  return (
    <Link className={cn('gz-office gz-plain', worn.wears && 'gz-own')} href={contextHref(office)} style={worn.attrs.style}>
      {Sign ? <Sign /> : null}
      {office.name}
    </Link>
  )
}

/** The line over a title: what an entry is, how it stands, whose it is. */
export function KindLine({ entry, worn }: { entry: Article; worn: Dress }) {
  return (
    <p className="gz-kind">
      <strong>{typeLabel(entry)}</strong>
      <StandingLine entry={entry} />
      <Office entry={entry} worn={worn} />
    </p>
  )
}

const HEAD_PX = 64

/** Whoever an entry is given by: the head of a player, a picture, or their initials. */
export function Face({ byline, size }: { byline: ResolvedByline; size: number }) {
  const { avatar, name } = byline
  const box = { width: size, height: size }
  return avatar ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small head from the skin service or an upload's thumbnail, never through the image optimiser
    <img
      alt={avatar.alt}
      className={cn('gz-face', avatar.pixelated && 'gz-pixels')}
      height={avatar.pixelated ? HEAD_PX : size}
      loading="lazy"
      src={avatar.url}
      style={box}
      width={avatar.pixelated ? HEAD_PX : size}
    />
  ) : (
    <span aria-hidden="true" className="gz-face gz-initials" style={{ ...box, fontSize: Math.round(size * 0.42) }}>
      {bylineInitials(name)}
    </span>
  )
}

/** A byline: a head, a name and what they are. */
export function By({ byline }: { byline: ResolvedByline }) {
  return (
    <div className="gz-by">
      <Face byline={byline} size={40} />
      <div>
        <strong>{byline.name}</strong>
        {byline.title}
      </div>
    </div>
  )
}

/** One row of a list: its number on the strip, in its paint, and its title, type and date beside it. */
export function EntryRow({ entry, tree, home, heading: Heading = 'h3' }: { entry: RegisterEntry; tree: SiteTree; home: string; heading?: 'h2' | 'h3' | 'h4' }) {
  const style = articleStyle(tree, entry)
  const worn = dress('gazette', style)
  const standing = standingOf(entry)
  const number = numberOf(entry)
  const narrow = number !== null && number.number > 9
  return (
    <li className={cn('gz-row gz-item', PAINT[standing], standing !== 'on-record' && 'gz-paper', worn.wears && 'gz-own')} style={worn.wears ? worn.attrs.style : undefined}>
      <p className={cn('gz-item-no', narrow && 'gz-narrow')} style={{ '--rsb': bearing(number?.number ?? 0, narrow) } as CSSProperties}>
        {number ? (
          <>
            <span className="sr-only">No. </span>
            {number.number}
          </>
        ) : null}
      </p>
      <div className="gz-main">
        <div className="gz-cols">
          <Heading className="gz-item-title">
            <Link className="gz-plain" href={articleHref(entry)}>
              {entry.title}
            </Link>
          </Heading>
          <p className="gz-meta">
            <strong>{typeLabel(entry)}</strong>
            {sectionOf(entry) ? <Office entry={entry} worn={worn} /> : <span>{contextOf(entry)?.name ?? home}</span>}
            <span className="gz-when">
              <StandingLine entry={entry} />
            </span>
          </p>
        </div>
      </div>
    </li>
  )
}

type RowsProps = {
  entries: RegisterEntry[]
  tree: SiteTree
  /** What an entry of no office comes from: the top-level context's name. */
  home: string
  /** The level of the years' headings; the titles are one below. */
  level?: 2 | 3
}

/** A list of entries, each year's under its figure on the strip. */
export function Rows({ entries, tree, home, level = 2 }: RowsProps) {
  const Year = `h${level}` as 'h2' | 'h3'
  const heading = `h${level + 1}` as 'h3' | 'h4'
  return byYear(entries).map(({ year, entries: ofYear }) => (
    <div className="gz-of-year" key={year}>
      <div className="gz-row">
        <Year className="gz-year">{year}</Year>
      </div>
      <ol className="gz-entries">
        {ofYear.map((entry) => (
          <EntryRow entry={entry} heading={heading} home={home} key={entry.id} tree={tree} />
        ))}
      </ol>
    </div>
  ))
}

/** A row of a page: something on the strip, and the paper beside it. */
export function Row({ side, children, className }: { side?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('gz-row', className)}>
      {side ? <div className="gz-side">{side}</div> : null}
      <div className="gz-main">{children}</div>
    </div>
  )
}
