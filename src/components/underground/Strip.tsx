import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { articleHref, contextOf, formatDate, typeLabel } from '@/components/site/format'
import type { Article } from '@/payload-types'

import { inkVars } from './inks'
import css from './press.module.css'
import { sheetOf, type Sheet } from './sheets'
import { Credit } from './Signature'

/** Folded sheets kept in a pile, seen from the side: none of them quite lines up. */
const NUDGE = [
  '',
  'sm:ml-3 sm:-mr-3',
  'sm:-ml-1.5 sm:mr-1.5',
  'sm:ml-1.5 sm:-mr-1.5',
  'sm:-ml-2.5 sm:mr-2.5',
]

export function Pile({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn('space-y-1.5', className)}>{children}</ul>
}

/** One folded sheet in the pile: its stock says what it is from across the room. */
export function Strip({
  href,
  title,
  sheet,
  index,
  style,
  before,
  after,
}: {
  href: string
  title: string
  sheet?: Sheet
  index: number
  style?: React.CSSProperties
  before?: ReactNode
  after?: ReactNode
}) {
  return (
    <li
      data-stock={sheet}
      style={style}
      className={cn(
        'group grid gap-x-6 gap-y-1 border-l-[10px] border-(--accent) px-4 py-3 sm:items-center sm:px-5',
        before ? 'sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]' : 'sm:grid-cols-[minmax(0,1fr)_auto]',
        css.paper,
        NUDGE[index % NUDGE.length],
      )}
    >
      {before ? <p className="text-[13px]">{before}</p> : null}
      <h2 className="font-stencil text-2xl font-extrabold leading-none text-aniline-700 sm:text-[1.75rem]">
        <Link
          href={href}
          className="decoration-(--accent) decoration-4 underline-offset-4 after:absolute after:inset-0 group-hover:underline"
        >
          {title}
        </Link>
      </h2>
      <div className="text-[13px] sm:text-right">{after}</div>
    </li>
  )
}

/** An article as a strip: its type, its headline, who (or nobody) wrote it and when. */
export function ArticleStrip({ article, index }: { article: Article; index: number }) {
  const dateTime = article.publishedAt ?? article.createdAt
  const date = formatDate(dateTime)
  return (
    <Strip
      href={articleHref(article)}
      title={article.title}
      sheet={sheetOf(article)}
      index={index}
      style={inkVars(contextOf(article))}
      before={<span className="font-bold">{typeLabel(article)}</span>}
      after={
        <>
          {date ? <time dateTime={dateTime}>{date}</time> : null}
          <Credit article={article} />
        </>
      }
    />
  )
}
