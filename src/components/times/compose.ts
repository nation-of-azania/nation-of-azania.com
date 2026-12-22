import { resolveByline, resolveImage } from '@/components/site/format'
import type { Article } from '@/payload-types'

/**
 * How the Times lays out a page from whatever stories there are. A template
 * with nine places looks broken with three stories in it, so nothing here
 * has places: the stories come first, and the page is broken into rows that
 * they fill to the edge.
 */

/** A story in the column beside the lead, with its picture or without. */
export type SideStory = { article: Article; pictured: boolean }

export type Front = {
  lead: Article
  /** The column beside the lead; empty when the lead takes the whole width. */
  side: SideStory[]
  /** The rest, in rows of one to four. */
  rows: Article[][]
}

/** Lines a text takes at so many characters to the line. */
const lines = (text: string | null | undefined, perLine: number, most = Infinity) =>
  text ? Math.min(most, Math.ceil((text.length + perLine * 0.35) / perLine)) : 0

/** Past this many characters a headline is set smaller, or it would be the page. */
export const LONG_HEADLINE = 90

const isLong = (article: Article) => article.title.length > LONG_HEADLINE

/** How tall the lead stands beside a side column, in px, on a page 1168px wide. */
const leadHeight = (lead: Article) =>
  (isLong(lead) ? lines(lead.title, 35) * 50 : lines(lead.title, 28) * 61) +
  (30 + 24 + 449 + 20) +
  Math.max(60, lines(lead.excerpt, 70, 7) * 29)

/** How tall a story stands in the side column. */
function sideHeight(article: Article, pictured: boolean): number {
  const headline = isLong(article) ? lines(article.title, 26) * 28 : lines(article.title, pictured ? 21 : 19) * 36
  return 26 + headline + lines(article.excerpt, 40, 5) * 25.5 + 42 + (pictured ? 220 : 0)
}

/** Between two stories in the side column. */
const GAP = 51

/**
 * The stories beside the lead: one, two or three of the next, with their
 * pictures or without, whichever come out closest to the lead's height.
 * Null when none do, and the lead is better off alone.
 */
function sideColumn(lead: Article, rest: Article[]): SideStory[] | null {
  const target = leadHeight(lead)
  let best: { side: SideStory[]; cost: number } | null = null
  const consider = (side: SideStory[], height: number, dropped: number) => {
    const off = height - target
    if (side.length > 0 && off > -260 && off < 110) {
      const cost = Math.abs(off) + (off > 0 ? 20 : 0) + dropped * 60
      if (!best || cost < best.cost) best = { side, cost }
    }
    const article = rest[side.length]
    if (!article || side.length === 3 || off > 110) return
    const next = height + (side.length > 0 ? GAP : 0)
    const hasPicture = Boolean(resolveImage(article.featuredImage, 'card'))
    if (hasPicture) consider([...side, { article, pictured: true }], next + sideHeight(article, true), dropped)
    consider([...side, { article, pictured: false }], next + sideHeight(article, false), dropped + (hasPicture ? 1 : 0))
  }
  consider([], 0, 0)
  return (best as { side: SideStory[] } | null)?.side ?? null
}

/** How many stories each row holds: threes and fours, with a two or a one only where there is nothing else for it. */
export function rowsOf(count: number): number[] {
  if (count <= 0) return []
  if (count <= 4) return [count]
  if (count === 5) return [2, 3]
  // As many threes as leave a multiple of four.
  const threes = [0, 3, 2, 1][count % 4]
  return [...Array<number>(threes).fill(3), ...Array<number>((count - threes * 3) / 4).fill(4)]
}

export function inRows(stories: Article[], sizes = rowsOf(stories.length)): Article[][] {
  const rows: Article[][] = []
  let at = 0
  for (const size of sizes) {
    rows.push(stories.slice(at, at + size))
    at += size
  }
  return rows
}

/**
 * The front page: a lead, a column of stories beside it when it has a
 * picture and there are enough of them to stand as tall, and rows under
 * both.
 */
export function composeFront(pinned: Article[], latest: Article[]): Front | null {
  const stories = [...pinned, ...latest]
  const [lead, ...rest] = stories
  if (!lead) return null
  const side = (resolveImage(lead.featuredImage, 'hero') && sideColumn(lead, rest)) || []
  return { lead, side, rows: inRows(rest.slice(side.length)) }
}

/** Cut at a word, for a text whose end carries a link. */
export function cut(text: string, most: number): string {
  if (text.length <= most) return text
  const short = text.slice(0, most)
  return `${short.slice(0, short.lastIndexOf(' ')).replace(/[\s,;:.–—-]+$/, '')}…`
}

/**
 * A text in two parts, the first of them enough by itself where there is
 * little room (a phone): its first sentences, as many as make a few lines.
 * The second part is empty when there's nothing to leave out.
 */
export function opening(text: string, most = 150): [string, string] {
  let end = 0
  for (const stop of text.matchAll(/[.!?…]["’”)]*(?=\s+\p{Lu})/gu)) {
    const at = stop.index + stop[0].length
    if (end >= 60 && at > most) break
    end = at
  }
  return end >= 60 ? [text.slice(0, end), text.slice(end)] : [text, '']
}

/** The writer's face goes on a signed view: a person speaking, not the paper. */
export const isSigned = (article: Article): boolean =>
  article.type === 'opinion' && Boolean(resolveByline(article))
