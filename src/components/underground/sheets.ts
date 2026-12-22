import { typesOf } from '@/contexts/designs'
import type { Article } from '@/payload-types'

/**
 * What hangs on an underground paper's board. Each type is a paper of its
 * own (press.module.css), so a reader knows a leak from a worry from across
 * the room. Three are taken down and read as a sheet in the hand; the other
 * three are a few sentences long and are read where they hang (`short`),
 * though each has its own page and link all the same.
 */
export type Sheet = 'leaflet' | 'leak' | 'manifesto' | 'story' | 'worry' | 'small-ad'

export const SHEETS: Record<
  Sheet,
  {
    short: boolean
    /** Stamped on the sheet's own page. */
    stamp: string
    /** For when nobody signed it. */
    unsigned: string
    /** Where the rest of it is, at the foot of a piece that doesn't fit on the board. */
    more: string
  }
> = {
  leaflet: {
    short: false,
    stamp: 'Fold twice',
    unsigned: 'Unsigned, on purpose.',
    more: 'Unfold it',
  },
  leak: {
    short: false,
    stamp: 'Copy 4 of 3',
    unsigned: 'It came under the door. We didn’t ask.',
    more: 'Read the copy',
  },
  manifesto: {
    short: false,
    stamp: 'Read it out loud',
    unsigned: 'Nobody signed it. Plenty agreed.',
    more: 'Hear it out',
  },
  story: {
    short: true,
    stamp: 'As told to us',
    unsigned: 'Somebody told us. That’s all we’ll say.',
    more: 'The rest is on the back',
  },
  worry: {
    short: true,
    stamp: 'Not just you',
    unsigned: 'Whoever it was: you’re not the only one.',
    more: 'The rest is on the back',
  },
  'small-ad': {
    short: true,
    stamp: 'Tear one off',
    unsigned: 'Ask around. They’ll find you.',
    more: 'The rest is on the back',
  },
}

/** The sheet an article is printed on; one left over from another design is a leaflet. */
export const sheetOf = (article: Pick<Article, 'type'>): Sheet =>
  typesOf('underground').includes(article.type) ? (article.type as Sheet) : 'leaflet'
