import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { Pagination } from '@/components/site/Pagination'
import css from '@/components/underground/press.module.css'
import { ArticleStrip, Pile } from '@/components/underground/Strip'
import { TYPE_LABELS } from '@/contexts/designs'
import { archiveHref } from '@/lib/site'

import type { ArchiveProps } from '../types'

/** Everything an underground paper has ever hung up: taken down to make room, and kept in a pile, newest on top, by kind. */
export function Archive({ top, result, page, type, types }: ArchiveProps) {
  const docs = result?.docs ?? []
  const totalDocs = result?.totalDocs ?? 0
  return (
    <div data-board className="mx-auto max-w-5xl px-4 pb-4 pt-6 sm:px-6">
      <h1
        className={cn(
          'font-stencil text-6xl font-extrabold leading-[0.9] text-aniline-700 md:text-8xl',
          css.overprint,
        )}
      >
        Back issues
      </h1>
      <p className="mt-4 max-w-xl leading-relaxed">
        One copy of everything that ever hung on this board, newest on top. We won’t say where we
        keep the rest.
      </p>
      {types.length > 1 ? (
        <nav aria-label="Filter by type" className="mt-6">
          <ul className="flex flex-wrap gap-2 text-[15px]">
            {[null, ...types].map((option) => (
              <li
                key={option ?? 'all'}
                data-stock={option ?? undefined}
                className={cn(css.paper, 'transition-none')}
              >
                <Link
                  href={archiveHref(top, option)}
                  prefetch={false}
                  aria-current={option === type ? 'page' : undefined}
                  className="block border-2 border-transparent px-3 py-1.5 hover:border-aniline-700 aria-[current]:bg-aniline-700 aria-[current]:text-white"
                >
                  {option ? TYPE_LABELS[option] : 'Everything'}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {docs.length > 0 ? (
        <>
          <p className="mt-8 text-[13px]">
            {totalDocs} {totalDocs === 1 ? 'piece' : 'pieces'}
          </p>
          <Pile className="mt-3">
            {docs.map((article, index) => (
              <ArticleStrip key={article.id} article={article} index={index} />
            ))}
          </Pile>
          <Pagination
            tone="underground"
            page={result?.page ?? page}
            totalPages={result?.totalPages ?? 1}
            hasPrevPage={result?.hasPrevPage ?? false}
            hasNextPage={result?.hasNextPage ?? false}
            hrefFor={(target) => archiveHref(top, type, target)}
          />
        </>
      ) : (
        <div className="py-14">
          <p className="font-stencil text-3xl font-extrabold leading-none text-aniline-700">
            {totalDocs > 0 ? `There is no page ${page}.` : 'The pile is empty.'}
          </p>
          <p className="mt-3">
            {totalDocs > 0 ? (
              <>
                Somebody must have taken it.{' '}
                <Link
                  href={archiveHref(top, type)}
                  prefetch={false}
                  className="font-bold underline underline-offset-4"
                >
                  Back to the first page
                </Link>
              </>
            ) : (
              'Nothing has hung here yet, or every copy is out doing its work.'
            )}
          </p>
        </div>
      )}
    </div>
  )
}
