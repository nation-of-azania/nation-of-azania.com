import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { COLUMN, H1, H2, Item, Kind, TEXT_LINK, WriteHere } from '@/components/news/parts'
import { Link as SiteLink } from '@/components/site/Link'
import { branchHref, getNewsFront } from '@/lib/press'
import { archiveHref, contextHref } from '@/lib/site'
import { WHO_MAY_WRITE } from '@/press/words'

import type { HomeProps } from '../types'

/**
 * The front of Azeegle News: the newest of all three kinds together, each
 * card saying where it leads, with the key to them over the list; beside
 * it the branches that are open, the firms that publish on their own
 * websites, and how a firm asks to be here. On the day it opens there is
 * only the Times, and the page says what the rest will be.
 */

const KEY: { kind: 'branch' | 'away' | 'times'; label: string; text: string }[] = [
  { kind: 'branch', label: 'A branch', text: 'An article by a licensed firm from another nation, kept here in Azeegle’s branch for that nation.' },
  { kind: 'away', label: 'Away', text: 'A link to a firm’s own website. It leaves Azeegle, and says where to.' },
  { kind: 'times', label: 'The Azanian Times', text: 'Azania’s own newspaper, at its own address.' },
]

const PANEL = 'rounded-3xl bg-white p-6 shadow-[0_1px_2px_rgba(11,42,64,0.1)]'

export async function Home({ top }: HomeProps) {
  const { items, branches, sites } = await getNewsFront()
  const [lead, ...rest] = items
  const rules = `${contextHref(top)}/${WHO_MAY_WRITE.slug}`
  const hosted = items.some((item) => item.kind === 'branch')
  return (
    <div className={cn(COLUMN, 'pb-16 pt-8 md:pb-24 md:pt-12')}>
      <header className="max-w-[46rem]">
        <h1 className={cn(H1, 'text-balance text-[2.5rem] md:text-[3.5rem]')}>{top.tagline || 'The news from everywhere we look.'}</h1>
        <p className="mt-4 text-[18px] leading-relaxed md:text-[20px]">
          A headline here leads to one of three places. Each says which before you follow it.
        </p>
      </header>
      <ul className="mt-7 grid gap-x-8 gap-y-4 md:grid-cols-3">
        {KEY.map((entry) => (
          <li className="text-[15px] leading-normal" key={entry.kind}>
            <Kind kind={entry.kind}>{entry.label}</Kind>
            <p className="mt-2 text-azeegle-ink">{entry.text}</p>
          </li>
        ))}
      </ul>

      <div className="mt-10 grid items-start gap-x-8 gap-y-12 md:mt-14 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section aria-labelledby="latest">
          <h2 className={H2} id="latest">
            Latest
          </h2>
          {lead ? (
            <ol className="mt-5 grid gap-4 sm:grid-cols-2 md:gap-5">
              <li className="sm:col-span-2">
                <Item item={lead} lead />
              </li>
              {rest.map((item) => (
                <li className="grid" key={item.key}>
                  <Item item={item} />
                </li>
              ))}
            </ol>
          ) : (
            <div className={cn(PANEL, 'mt-5')}>
              <p className="font-azeegle text-[1.5rem] font-medium leading-tight">Nothing yet. We have looked.</p>
              <p className="mt-2 text-[17px] leading-relaxed">The moment something is published, it will be here.</p>
            </div>
          )}
          {hosted ? (
            <p className="mt-6 text-[16px]">
              <SiteLink className={TEXT_LINK} href={archiveHref(top)}>
                Every article in the branches
              </SiteLink>
            </p>
          ) : null}
        </section>

        <div className="grid gap-5">
          <section aria-labelledby="branches" className={PANEL}>
            <h2 className="font-azeegle text-[1.5rem] font-medium leading-tight" id="branches">
              Branches
            </h2>
            <p className="mt-2 text-[15px] leading-normal text-azeegle-mute">
              One for each nation with a licensed firm writing here. A branch is Azeegle’s, not that nation’s voice.
            </p>
            {branches.length > 0 ? (
              <ul className="mt-4 border-t border-azeegle-sky">
                {branches.map((branch) => (
                  <li className="border-b border-azeegle-sky" key={branch.id}>
                    <Link className="flex items-center justify-between gap-3 py-3 font-azeegle text-[1.125rem] font-medium hover:text-azeegle-sea" href={branchHref(branch)} prefetch={false}>
                      <span className="min-w-0 [overflow-wrap:anywhere]">{branch.name}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-2xl bg-azeegle-haze px-4 py-3 text-[16px] leading-normal">
                None is open yet. A branch opens with the first article a firm publishes in it.
              </p>
            )}
          </section>

          {sites.length > 0 ? (
            <section aria-labelledby="sites" className="rounded-3xl border-2 border-dashed border-azeegle-shoal p-6">
              <h2 className="font-azeegle text-[1.5rem] font-medium leading-tight" id="sites">
                Firms’ own websites
              </h2>
              <p className="mt-2 text-[15px] leading-normal text-azeegle-mute">
                Licensed firms that publish at home. These links leave Azeegle; what is on those pages is the firm’s.
              </p>
              <ul className="mt-4 border-t border-azeegle-sky">
                {sites.map((firm) => (
                  <li className="border-b border-azeegle-sky py-3 text-[15px] leading-snug" key={firm.id}>
                    <p className="font-azeegle text-[1.125rem] font-medium [overflow-wrap:anywhere]">{firm.name}</p>
                    <p className="text-azeegle-mute [overflow-wrap:anywhere]">
                      {firm.home}
                      {firm.number ? ` · Licence No. ${firm.number}` : ''}
                    </p>
                    {firm.owner ? (
                      <p className="mt-0.5 [overflow-wrap:anywhere]">
                        Owned by{' '}
                        <Link className={cn(TEXT_LINK, 'inline-block py-1')} href={firm.owner.href} prefetch={false}>
                          {firm.owner.name}
                        </Link>
                      </p>
                    ) : null}
                    {firm.website && firm.host ? (
                      <a className={cn(TEXT_LINK, 'mt-1 inline-block py-1 [overflow-wrap:anywhere]')} href={firm.website} rel="noopener nofollow ugc">
                        {firm.host}
                        <span className="sr-only"> (leaves Azeegle)</span>
                        <span aria-hidden="true"> ↗</span>
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <WriteHere rulesHref={rules} />
        </div>
      </div>
    </div>
  )
}
