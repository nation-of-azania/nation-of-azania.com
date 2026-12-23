import { cn } from '@/blocks/components/shared'
import { COLUMN, H1, H2, Kind, Row, TEXT_LINK, WriteHere } from '@/components/news/parts'
import { Link } from '@/components/site/Link'
import { getFirms } from '@/lib/press'
import { archiveHref, contextHref } from '@/lib/site'
import { WHO_MAY_WRITE } from '@/press/words'

import type { SectionProps } from '../types'

const idOf = (value: number | { id: number } | null | undefined) => (typeof value === 'number' ? value : value?.id)

/**
 * A nation's branch of Azeegle News. It says first what it is: Azeegle's
 * branch, where licensed firms from that nation write, and not that
 * nation's voice. Then the firms that have written in it, which may be
 * several, and their articles, each with its firm.
 */
export async function Section({ context, chain, pinned, latest }: SectionProps) {
  const top = chain[0]
  const articles = [...pinned, ...latest]
  const all = await getFirms()
  const firmOf = (licence: unknown) => all.find((firm) => firm.id === idOf(licence as number)) ?? null
  const firms = all.filter((firm) => articles.some((article) => idOf(article.licence) === firm.id))
  return (
    <div className={cn(COLUMN, 'pb-16 pt-8 md:pb-24 md:pt-12')}>
      <header className="max-w-[46rem]">
        <p>
          <Kind kind="branch">A branch of Azeegle News</Kind>
        </p>
        <h1 className={cn(H1, 'mt-4 text-balance text-[2.75rem] [overflow-wrap:anywhere] md:text-[4rem]')}>{context.name}</h1>
        <p className="mt-4 text-[18px] leading-relaxed md:text-[20px]">
          This is Azeegle’s branch for {context.name}. Licensed press firms from there write in it, and each article
          speaks for its firm. It is not the voice of {context.name}, nor of Azania.
        </p>
      </header>

      <div className="mt-10 grid items-start gap-x-8 gap-y-12 md:mt-14 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section aria-labelledby="articles">
          <h2 className={H2} id="articles">
            Articles
          </h2>
          {articles.length > 0 ? (
            <ol className="mt-5 grid gap-4 md:gap-5">
              {articles.map((article) => (
                <li key={article.id}>
                  <Row article={article} firm={firmOf(article.licence)} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-5 text-[17px]">Nothing has been published in this branch yet.</p>
          )}
          {top ? (
            <p className="mt-6 text-[16px]">
              <Link className={TEXT_LINK} href={archiveHref(top)}>
                Every article in the branches
              </Link>
            </p>
          ) : null}
        </section>

        <div className="grid gap-5">
          {firms.length > 0 ? (
            <section aria-labelledby="firms" className="rounded-3xl bg-white p-6 shadow-[0_1px_2px_rgba(11,42,64,0.1)]">
              <h2 className="font-azeegle text-[1.5rem] font-medium leading-tight" id="firms">
                {firms.length === 1 ? 'The firm writing here' : 'The firms writing here'}
              </h2>
              <ul className="mt-4 border-t border-azeegle-sky">
                {firms.map((firm) => (
                  <li className="border-b border-azeegle-sky py-3 text-[15px] leading-snug" key={firm.id}>
                    <p className="font-azeegle text-[1.125rem] font-medium [overflow-wrap:anywhere]">{firm.name}</p>
                    {firm.motto ? <p className="italic [overflow-wrap:anywhere]">{firm.motto}</p> : null}
                    <p className="mt-1 [overflow-wrap:anywhere]">{firm.covers}</p>
                    <p className="mt-1 text-azeegle-mute [overflow-wrap:anywhere]">
                      {[firm.publisher ? `Published by ${firm.publisher}` : null, firm.home, firm.number ? `Licence No. ${firm.number}` : null].filter(Boolean).join(' · ')}
                    </p>
                    {firm.owner ? (
                      <p className="mt-0.5 [overflow-wrap:anywhere]">
                        Owned by{' '}
                        <Link className={cn(TEXT_LINK, 'inline-block py-1')} href={firm.owner.href} prefetch={false}>
                          {firm.owner.name}
                        </Link>
                      </p>
                    ) : null}
                    {firm.suspendedAt ? (
                      <p className="mt-2 border-l-4 border-stamp-stop pl-3 font-semibold text-stamp-stop">
                        Licence suspended. Nothing new appears from this firm; what was published stays.
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {top ? <WriteHere rulesHref={`${contextHref(top)}/${WHO_MAY_WRITE.slug}`} /> : null}
        </div>
      </div>
    </div>
  )
}
