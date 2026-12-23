import type { Article } from '@/payload-types'

import { gazetteYearOf, numberOf, standingOf } from './record'

/**
 * The register: what the Gazette's lists know of an entry, and finding one
 * in them. Pure, over a list read once (src/lib/gazette.ts), checked in
 * scripts/test-gazette.ts.
 */

/** An entry as a list shows it, without its text. */
export type RegisterEntry = Pick<
  Article,
  | 'id'
  | 'title'
  | 'slug'
  | 'type'
  | 'style'
  | 'context'
  | 'pinned'
  | 'publishedAt'
  | 'createdAt'
  | 'gazetteYear'
  | 'gazetteNumber'
  | 'withdrawnOn'
  | '_status'
>

/** When an entry was entered into the record (ISO). */
export const enteredAt = (entry: Pick<Article, 'publishedAt' | 'createdAt'>): string => entry.publishedAt ?? entry.createdAt

/** What the line over a title says of how an entry stands, and the day it says it of. */
export function standingWords(entry: Parameters<typeof standingOf>[0] & Pick<Article, 'publishedAt' | 'createdAt' | 'withdrawnOn'>): {
  words: string | null
  at: string | null
} {
  switch (standingOf(entry)) {
    case 'draft':
      return { words: 'Draft, not in the record', at: null }
    case 'in-force':
      return { words: 'In force since', at: enteredAt(entry) }
    case 'withdrawn':
      return { words: 'Withdrawn on', at: entry.withdrawnOn ?? null }
    default:
      return { words: null, at: enteredAt(entry) }
  }
}

/** The year an entry is listed under: its number's, or its date's while it has none. */
export const yearOf = (entry: RegisterEntry): number => numberOf(entry)?.year ?? gazetteYearOf(enteredAt(entry))

/** As the register runs: the newest year first, and in a year the highest number. */
export function byNumber(a: RegisterEntry, b: RegisterEntry): number {
  return (
    yearOf(b) - yearOf(a) ||
    (b.gazetteNumber ?? 0) - (a.gazetteNumber ?? 0) ||
    enteredAt(b).localeCompare(enteredAt(a)) ||
    b.id - a.id
  )
}

/** Entries under the year they are counted in, in the order given. */
export function byYear<T extends RegisterEntry>(entries: T[]): { year: number; entries: T[] }[] {
  const years: { year: number; entries: T[] }[] = []
  for (const entry of entries) {
    const year = yearOf(entry)
    const last = years[years.length - 1]
    if (last?.year === year) last.entries.push(entry)
    else years.push({ year, entries: [entry] })
  }
  return years
}

/** How many entries there are of each type, in the order `types` gives, those without any left out. */
export function countTypes<T extends string>(entries: { type: string }[], types: readonly T[]): { type: T; count: number }[] {
  return types
    .map((type) => ({ type, count: entries.filter((entry) => entry.type === type).length }))
    .filter(({ count }) => count > 0)
}

/** The decrees in force, those the front keeps first (pinned), then the newest. */
export const inForce = <T extends RegisterEntry>(entries: T[], now = Date.now()): T[] =>
  entries
    .filter((entry) => standingOf(entry, now) === 'in-force')
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || byNumber(a, b))

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** What a query asks for by number: "2026/2", "No. 2", "2026", or null when it's words. */
function numberAsked(query: string): { year?: number; number?: number } | null {
  const short = query.match(/^(\d{4})\s*\/\s*(\d{1,4})$/)
  if (short) return { year: Number(short[1]), number: Number(short[2]) }
  const no = query.match(/^(?:no\.?|number|nr\.?|#)?\s*(\d{1,4})$/i)
  if (!no) return null
  // Four figures alone are a year; a year has no thousandth entry.
  return no[1].length === 4 ? { year: Number(no[1]) } : { number: Number(no[1]) }
}

/**
 * The entries a reader's query finds: by their number ("2026/2", "No. 2"),
 * their year ("2026"), or every word of the query in the title or the name
 * of the office ("girlietown grove"), whatever its case and accents. A
 * citation is found however it was copied: "Azania Gazette 2026/2, para. 3".
 */
export function findEntries<T extends RegisterEntry>(entries: T[], query: string, officeOf: (entry: T) => string): T[] {
  const wanted = query
    .trim()
    .replace(/^azania gazette\s+/i, '')
    .replace(/^(\d{4}\/\d{1,4}),.*$/, '$1')
  if (!wanted) return entries
  const asked = numberAsked(wanted)
  if (asked) {
    const found = entries.filter(
      (entry) =>
        (asked.year === undefined || yearOf(entry) === asked.year) &&
        (asked.number === undefined || entry.gazetteNumber === asked.number),
    )
    // A figure in a title counts too: "RS-1", "Resolution 12".
    if (found.length || asked.year !== undefined) return found
  }
  const words = plain(wanted).split(/\s+/)
  return entries.filter((entry) => {
    const text = plain(`${entry.title} ${officeOf(entry)}`)
    return words.every((word) => text.includes(word))
  })
}
