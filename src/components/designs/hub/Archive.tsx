import { cn } from '@/blocks/components/shared'
import { COLUMN, H1, Row, TEXT_LINK } from '@/components/news/parts'
import { Link } from '@/components/site/Link'
import { Pagination } from '@/components/site/Pagination'
import { TYPE_LABELS } from '@/contexts/designs'
import { getFirms } from '@/lib/press'
import { archiveHref, getSiteTree } from '@/lib/site'

import type { ArchiveProps } from '../types'

const idOf = (value: number | { id: number } | null | undefined) => (typeof value === 'number' ? value : value?.id)

/** Every article in the branches, newest first, each with its branch and its firm. Links away and the Times aren't kept here. */
export async function Archive({ top, result, page, type, types }: ArchiveProps) {
  const docs = result?.docs ?? []
  const totalDocs = result?.totalDocs ?? 0
  const [firms, tree] = await Promise.all([getFirms(), getSiteTree()])
  return (
    <div className={cn(COLUMN, 'max-w-4xl pb-16 pt-8 md:pb-24 md:pt-12')}>
      <header>
        <h1 className={cn(H1, 'text-balance text-[2.5rem] md:text-[3.5rem]')}>In the branches</h1>
        <p className="mt-4 text-[18px] leading-relaxed md:text-[20px]">
          Every article by a licensed firm, newest first{totalDocs > 0 ? `: ${totalDocs} in all` : ''}. Each speaks for its firm.
        </p>
      </header>
      {types.length > 1 ? (
        <nav aria-label="Kind of article" className="mt-6">
          <ul className="flex flex-wrap gap-2 text-[15px] font-semibold">
            {[null, ...types].map((option) => (
              <li key={option ?? 'all'}>
                <Link
                  aria-current={option === type ? 'page' : undefined}
                  className="inline-flex min-h-10 items-center rounded-full bg-white px-4 hover:text-azeegle-sea aria-[current]:bg-azeegle-ink aria-[current]:text-white"
                  href={archiveHref(top, option)}
                >
                  {option ? TYPE_LABELS[option] : 'All'}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {docs.length > 0 ? (
        <>
          <ol className="mt-7 grid gap-4 md:gap-5">
            {docs.map((article) => (
              <li key={article.id}>
                <Row
                  article={article}
                  branch={tree.ancestors(idOf(article.context) ?? -1)[1]?.name}
                  firm={firms.find((firm) => firm.id === idOf(article.licence)) ?? null}
                />
              </li>
            ))}
          </ol>
          <Pagination
            hasNextPage={result?.hasNextPage ?? false}
            hasPrevPage={result?.hasPrevPage ?? false}
            hrefFor={(target) => archiveHref(top, type, target)}
            page={result?.page ?? page}
            tone="hub"
            totalPages={result?.totalPages ?? 1}
          />
        </>
      ) : (
        <p className="mt-7 rounded-3xl bg-white p-6 text-[18px]">
          {totalDocs > 0 ? (
            <>
              There is no page {page}.{' '}
              <Link className={cn(TEXT_LINK, 'whitespace-nowrap')} href={archiveHref(top, type)}>
                Back to the first
              </Link>
            </>
          ) : (
            'No branch is open yet. A branch opens with the first article a firm publishes in it.'
          )}
        </p>
      )}
    </div>
  )
}
