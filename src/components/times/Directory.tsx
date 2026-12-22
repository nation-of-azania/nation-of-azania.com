import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { archiveHref, contextHref, feedHref } from '@/lib/site'
import type { Context } from '@/payload-types'

type Entry = { href: string; name: string; line: string | null | undefined; feed?: boolean; prefetch?: boolean }

const ENTRY =
  'border-b border-news-300 pb-3 pt-3.5 transition-colors md:pb-3.5 md:pt-4 hover:text-cinnabar'

/**
 * What else is inside the paper, at the foot of the front page: the desks
 * that have no story above, the archive, and the paper by wire. The entries
 * are cut to fill their last row.
 */
export function Directory({ top, desks }: { top: Context; desks: Context[] }) {
  const entries: Entry[] = [
    ...desks.map((desk) => ({ href: contextHref(desk), name: desk.name, line: desk.tagline })),
    { href: archiveHref(top), name: 'Archive', line: 'Every story since the first issue', prefetch: false },
    { href: feedHref(top), name: 'By wire', line: 'The paper as an RSS feed', feed: true },
  ]
  const across = entries.length < 4 ? entries.length : entries.length % 3 === 0 ? 3 : 4
  const over = entries.length % across
  // The last one takes what is left of its row.
  const last = over === 0 ? '' : ['', 'lg:col-span-4', 'lg:col-span-3', 'lg:col-span-2'][over]
  return (
    <section
      aria-label={`Inside ${top.name}`}
      className={cn(
        'mb-[34px] grid grid-cols-1 gap-x-[30px] border-t-4 border-news-900 md:mb-14 md:grid-cols-2',
        across === 2 ? '' : across === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
      )}
    >
      {entries.map((entry, index) => {
        const words = (
          <>
            <span className="block font-nameplate text-[29px] font-bold leading-none md:text-[32px]">{entry.name}</span>
            {entry.line ? <span className="mt-1 block text-news-500 md:mt-1.5">{entry.line}</span> : null}
          </>
        )
        const className = cn(
          ENTRY,
          index === entries.length - 1 && cn(last, entries.length % 2 === 1 && 'md:max-lg:col-span-2'),
        )
        return entry.feed ? (
          // The footer has it on a phone.
          <a className={cn(className, 'max-md:hidden')} href={entry.href} key={entry.href} type="application/rss+xml">
            {words}
          </a>
        ) : (
          <Link className={className} href={entry.href} key={entry.href} prefetch={entry.prefetch}>
            {words}
          </Link>
        )
      })}
    </section>
  )
}
