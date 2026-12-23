import type { Article } from '@/payload-types'

/**
 * What the Gazette's record says of an entry: its number, how it is quoted,
 * and whether it is in force. Entries are counted by the year, and an
 * entry's number is given once, when it is first published
 * (src/collections/Articles.ts → numberEntry), and stored with it: a law is
 * cited by its number, so it can't be worked out from what else happens to
 * be published. Pure, for the pages, the cards and the collection alike.
 */

type Numbered = Pick<Article, 'gazetteYear' | 'gazetteNumber'>

export type EntryNumber = { year: number; number: number }

/** The number an entry has been given; null for a draft that was never published. */
export const numberOf = (entry: Partial<Numbered> | null | undefined): EntryNumber | null =>
  entry?.gazetteYear != null && entry.gazetteNumber != null
    ? { year: entry.gazetteYear, number: entry.gazetteNumber }
    : null

/** The short form an entry is quoted by: "2026/2" is No. 2 of the year 2026. */
export const shortForm = ({ year, number }: EntryNumber): string => `${year}/${number}`

/** The year an entry is counted in: its date's, in UTC, whatever the server's own clock says. */
export const gazetteYearOf = (date: string | Date): number => {
  const year = new Date(date).getUTCFullYear()
  return Number.isNaN(year) ? new Date().getUTCFullYear() : year
}

/**
 * How an entry stands. A decree is in force from its date until the day it
 * is withdrawn; everything else is simply on the record; a draft is
 * neither yet.
 */
export type Standing = 'in-force' | 'withdrawn' | 'on-record' | 'draft'

export function standingOf(
  entry: Pick<Article, 'type'> & Partial<Numbered & Pick<Article, 'withdrawnOn' | '_status'>>,
  now = Date.now(),
): Standing {
  if (!numberOf(entry) && entry._status !== 'published') return 'draft'
  if (entry.type !== 'decree') return 'on-record'
  // From the start of the day named: the admin saves a day as its noon.
  return entry.withdrawnOn && Date.parse(entry.withdrawnOn.slice(0, 10)) <= now ? 'withdrawn' : 'in-force'
}
