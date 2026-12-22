import type { Article } from '@/payload-types'

import { sheetOf, SHEETS } from './sheets'

/** As much as fits on a scrap of paper: about 110 words. */
const ROOM = 640

type Node = { type?: string; text?: string; children?: unknown[] }

const textOf = (node: Node): string => {
  if (node.type === 'linebreak') return ' '
  return node.text ?? (node.children ?? []).map((child) => textOf(child as Node)).join('')
}

/**
 * A short piece's words, to be read on the board without opening it: its
 * paragraphs as plain text, and whether anything was left out (it ran too
 * long, or holds a picture, a map or another block), which is then on its
 * own page. Without any words of its own, its excerpt.
 */
export function wordsOf(article: Pick<Article, 'content' | 'excerpt'>): {
  paragraphs: string[]
  more: boolean
} {
  const paragraphs: string[] = []
  let room = ROOM
  let more = false
  const nodes = ((article.content?.root?.children ?? []) as Node[]).flatMap((node) =>
    node.type === 'list' ? ((node.children ?? []) as Node[]) : [node],
  )
  for (const node of nodes) {
    const text = textOf(node).trim()
    if (!text) {
      more ||= node.type !== 'paragraph'
      continue
    }
    if (text.length > room) {
      // Cut between words, and only when the first paragraph alone is too long.
      if (paragraphs.length === 0)
        paragraphs.push(`${text.slice(0, room).replace(/\s+\S*$/, '')} …`)
      more = true
      break
    }
    paragraphs.push(text)
    room -= text.length
  }
  if (paragraphs.length === 0 && article.excerpt) paragraphs.push(article.excerpt)
  return { paragraphs, more }
}

/** What an article says of itself where only a line or two fits: its excerpt, or a short piece's own words. */
export const gistOf = (article: Pick<Article, 'content' | 'excerpt' | 'type'>): string | null =>
  article.excerpt ||
  (SHEETS[sheetOf(article)].short ? wordsOf(article).paragraphs.join(' ') : '') ||
  null
