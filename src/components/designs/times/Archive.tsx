import Link from 'next/link'

import { Pagination } from '@/components/site/Pagination'
import { Listing } from '@/components/times/Listing'
import { COLUMN } from '@/components/times/Masthead'
import { TYPE_LABELS } from '@/contexts/designs'
import { archiveHref } from '@/lib/site'

import type { ArchiveProps } from '../types'

/** Every story the Times has printed, newest first, as an index: one to a line, by kind. */
export function Archive({ top, result, page, type, types }: ArchiveProps) {
  const docs = result?.docs ?? []
  const totalDocs = result?.totalDocs ?? 0
  return (
    <div className={COLUMN}>
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3 pb-6 pt-7 md:pb-8 md:pt-11">
        <div>
          <h1 className="font-nameplate text-[clamp(44px,8vw,92px)] font-bold leading-[0.88]">Archive</h1>
          <p className="mt-4 font-story text-xl leading-[1.35] md:text-[25px]">Every story since the first issue</p>
        </div>
        {totalDocs > 0 ? (
          <p className="text-news-500">
            {totalDocs} {totalDocs === 1 ? 'story' : 'stories'}
          </p>
        ) : null}
      </header>
      {types.length > 1 ? (
        <nav aria-label="Kind of story" className="border-t border-news-900">
          <ul className="no-scrollbar flex gap-x-[22px] overflow-x-auto font-semibold md:flex-wrap md:gap-x-[30px]">
            {[null, ...types].map((option) => (
              <li className="shrink-0" key={option ?? 'all'}>
                <Link
                  aria-current={option === type ? 'page' : undefined}
                  className="block border-b-[3px] border-transparent pb-2 pt-[11px] transition-colors hover:text-cinnabar focus-visible:-outline-offset-2 aria-[current]:border-cinnabar md:pb-[9px] md:pt-3"
                  href={archiveHref(top, option)}
                  prefetch={false}
                >
                  {option ? TYPE_LABELS[option] : 'All'}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {docs.length > 0 ? (
        <div className="pb-14">
          <ol className="border-t-4 border-news-900">
            {docs.map((article, index) => (
              <li className="border-b border-news-300 py-5 md:py-7" key={article.id}>
                <Listing article={article} eager={index < 3} />
              </li>
            ))}
          </ol>
          <Pagination
            hasNextPage={result?.hasNextPage ?? false}
            hasPrevPage={result?.hasPrevPage ?? false}
            hrefFor={(target) => archiveHref(top, type, target)}
            page={result?.page ?? page}
            tone="times"
            totalPages={result?.totalPages ?? 1}
          />
        </div>
      ) : (
        <p className="border-t-4 border-news-900 pb-20 pt-6 font-story text-xl">
          {totalDocs > 0 ? (
            <>
              There is no page {page}.{' '}
              <Link className="font-semibold text-cinnabar underline underline-offset-[3px]" href={archiveHref(top, type)} prefetch={false}>
                Back to the first →
              </Link>
            </>
          ) : (
            'Nothing printed here yet.'
          )}
        </p>
      )}
    </div>
  )
}
