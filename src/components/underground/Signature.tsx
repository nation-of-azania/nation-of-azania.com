import { cn } from '@/blocks/components/shared'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { resolveByline, type ResolvedByline } from '@/components/site/format'
import type { Article } from '@/payload-types'

import css from './press.module.css'
import { SHEETS, sheetOf } from './sheets'

/**
 * How an underground paper credits its writers: mostly, it doesn't. Without
 * a byline profile the name is struck out and the head is one with its eyes
 * barred, so an unsigned sheet reads as a decision rather than a gap. A
 * profile (a pen name, more often than not) is printed like any other.
 */

/** The byline profile and nothing else: the account that wrote it is never named. */
export const creditOf = (article: Pick<Article, 'byline'>): ResolvedByline | null =>
  resolveByline({ author: null, byline: article.byline })

/**
 * Nobody: an 8×8 head like any player's, hooded, with a bar across the eyes
 * in the paper's second ink, printed a pixel wide of where it should be.
 */
function Nobody({ size }: { size: number }) {
  return (
    <svg
      aria-hidden="true"
      className="shrink-0"
      height={size}
      shapeRendering="crispEdges"
      viewBox="0 0 8 8"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path className="fill-aniline-900" d="M0 0h8v8H0z" />
      <path className="fill-aniline-500" d="M2 2h4v5H2zM1 3h6v3H1z" />
      <path className="fill-aniline-700" d="M3 6h2v1H3zM1 2h1v1H1zM6 2h1v1H6z" />
      <path className="fill-(--accent)" d="M0 3h7v1H0z" />
      <path className="fill-aniline-900" d="M1 4h7v1H1z" />
    </svg>
  )
}

/** A name nobody will print: struck out for the eye, said outright to a screen reader. */
export function Struck({ className }: { className?: string }) {
  return (
    <>
      <span aria-hidden="true" className={cn(css.struck, className)} />
      <span className="sr-only">name withheld</span>
    </>
  )
}

/** The credit under a headline. */
export function Signature({ article, className }: { article: Article; className?: string }) {
  const byline = creditOf(article)
  return (
    <div className={cn('flex items-center gap-4', className)}>
      {byline ? (
        <BylineAvatar byline={byline} size={48} tone="underground" />
      ) : (
        <Nobody size={48} />
      )}
      <div className="min-w-0 leading-snug">
        <p className="font-bold">By {byline ? byline.name : <Struck />}</p>
        <p className="text-[15px]">{byline ? byline.title : SHEETS[sheetOf(article)].unsigned}</p>
      </div>
    </div>
  )
}

/** The one line at the foot of a card. */
export function Credit({ article, className }: { article: Article; className?: string }) {
  const byline = creditOf(article)
  return (
    <p className={cn('text-[13px]', className)}>
      By {byline ? <span className="font-bold">{byline.name}</span> : <Struck />}
      {byline?.title ? `, ${byline.title}` : null}
    </p>
  )
}
