import Link from 'next/link'

import { Item, Kind, NewsEmblem } from '@/components/news/parts'
import type { NewsItem } from '@/lib/press'

import { AzeegleWordmark } from './Wordmark'

/**
 * Azeegle News on the front page: the product, as the maps and Azeegle Gov
 * are shown, and beside it the newest of what only it has: articles in its
 * branches and links to firms' websites. Never a headline of the Times,
 * which is on the stand below. Until there is something of its own, the
 * three kinds of headline it keeps apart stand there instead.
 */
export function News({ href, items }: { href: string; items: NewsItem[] }) {
  return (
    <section aria-labelledby="news" className="bg-azeegle-haze">
      <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-6 py-20 md:py-28 lg:grid-cols-2 lg:items-center">
        <div className="max-w-xl">
          <div className="flex items-center gap-3 text-azeegle-sea">
            <NewsEmblem className="h-11 w-11" />
            <AzeegleWordmark className="h-8 w-auto" product="News" productClassName="text-azeegle-ink" />
          </div>
          <h2 className="mt-7 text-balance font-azeegle text-[2.5rem] font-medium leading-[1.05] tracking-[-0.01em] md:text-5xl" id="news">
            The news from everywhere we look.
          </h2>
          <p className="mt-5 text-lg leading-relaxed">
            Licensed press from other nations, in a branch of ours or on a website of theirs, and the Times. Every
            headline says where it leads. The firms publish by themselves, and nobody reads it first. We read it afterwards, like everyone else, only more closely.
          </p>
          <Link
            className="mt-8 inline-flex h-12 items-center rounded-full bg-azeegle-sea px-6 font-azeegle text-lg font-medium text-white transition-colors hover:bg-azeegle-deep focus-visible:outline-azeegle-ink"
            href={href}
            prefetch={false}
          >
            Open Azeegle News
          </Link>
        </div>
        {items.length > 0 ? (
          <ul aria-label="New in Azeegle News" className="grid gap-4">
            {items.map((item) => (
              <li key={item.key}>
                <Item item={item} level="h3" />
              </li>
            ))}
          </ul>
        ) : (
          <ul aria-label="What Azeegle News carries" className="grid gap-3 rounded-3xl bg-white p-6 text-[16px] leading-normal shadow-[0_1px_2px_rgba(11,42,64,0.1)] md:p-8">
            <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <Kind kind="branch">A branch</Kind> for each nation, where its licensed firms write.
            </li>
            <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-azeegle-sky pt-3">
              <Kind kind="away">Away</Kind> to a firm’s own website, and it says so.
            </li>
            <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-azeegle-sky pt-3">
              <Kind kind="times">The Azanian Times</Kind> at its own address.
            </li>
          </ul>
        )}
      </div>
    </section>
  )
}
