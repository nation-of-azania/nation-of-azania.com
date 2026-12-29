import Link from 'next/link'

import { HOLDING } from '@/business/azeegle'
import { companyHref } from '@/business/rules'
import { FeedLink } from '@/components/site/FeedLink'
import type { FrontTown, Paper } from '@/lib/azeegle'
import type { NewsItem } from '@/lib/press'
import { SITE_FEED_HREF } from '@/lib/site'
import type { Context } from '@/payload-types'

import './azeegle.css'
import { Business } from './Business'
import { Coverage } from './Coverage'
import { Gov } from './Gov'
import { News } from './News'
import { carried, Newsstand } from './Newsstand'
import { Nobody } from './Nobody'
import { Townscape } from './Townscape'
import { Watched } from './Watched'
import { AzeegleSymbol, AzeegleWordmark } from './Wordmark'

/**
 * Azeegle's front page: the company that keeps Azania, and the parts of
 * the nation it keeps. From the top: the town under its light, the maps,
 * the Government's branch with the Gazette, the register of companies
 * (./Business.tsx), Azeegle News, the other papers with their latest, how
 * it began, and the small print.
 *
 * The voice: a cheerful company that means well and has never been told
 * no. It says only true things about the site, never explains a joke, and
 * never makes one about a player. Nor beside the papers' latest, which may
 * be about a war: the words over the stand are plain ones. The footer's
 * last line steps out of the voice, and says plainly what this is.
 */

const PILL =
  'inline-flex h-12 items-center rounded-full px-5 font-azeegle text-[1.0625rem] sm:px-6 sm:text-lg font-medium transition-colors focus-visible:outline-azeegle-ink'
const H2 = 'font-azeegle text-[2.5rem] font-medium leading-[1.05] tracking-[-0.01em] text-azeegle-ink md:text-5xl'
/**
 * The town's place at the foot of the sky. On a phone it is cropped to the
 * sun and the lamp; a wider window sees more of the town, from the right
 * edge leftwards, until the whole picture fits at md and grows with it.
 */
const TOWN = 'absolute -bottom-px left-[max(-19rem,calc(100%-49rem))] w-[49rem] max-w-none md:left-0 md:w-full'

type FrontProps = {
  papers: Paper[]
  towns: FrontTown[]
  /** Where the window that isn't watching leads (./Nobody.tsx). Without one, every window watches. */
  rebels: Context | null
  /** Azeegle News, when it is open: where it is, and the newest of its own (never the Times'). */
  news: { href: string; items: NewsItem[] } | null
}

export function Front({ papers, towns, rebels, news }: FrontProps) {
  const stand = carried(papers)
  const gazette = stand.find((paper) => paper.design === 'gazette')
  const press = stand.filter((paper) => paper !== gazette)
  const links = [
    { href: '/maps', label: 'Maps' },
    { href: '/business', label: 'Business' },
    { href: '/pass', label: 'Pass' },
    ...(news ? [{ href: news.href, label: 'News' }] : []),
    ...stand.map((paper) => ({ href: paper.href, label: paper.short })),
  ]
  return (
    <div className="relative overflow-x-clip bg-white text-azeegle-ink">
      <header className="absolute inset-x-0 top-0 z-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-10 gap-y-3 px-6 pt-6 md:pt-8">
          <Link className="text-azeegle-sea focus-visible:outline-azeegle-ink" href="/" prefetch={false}>
            <AzeegleWordmark className="h-9 w-auto md:h-11" />
          </Link>
          <nav aria-label="Services">
            <ul className="-mx-2 flex flex-wrap text-[15px] font-semibold md:text-base">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    className="block rounded-full px-2 py-1.5 transition-colors hover:text-azeegle-sea focus-visible:outline-azeegle-ink md:px-3.5"
                    href={link.href}
                    prefetch={false}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      <main>
        <Watched className="relative overflow-clip bg-azeegle-sky">
          <Townscape className={TOWN} spare={rebels != null} />
          <div className="relative mx-auto max-w-6xl px-6 pb-[19rem] pt-40 md:min-h-[min(54vw+10rem,62rem)] md:pb-[24vw] md:pt-[clamp(8.5rem,13vw,12rem)]">
            <h1 className="max-w-[36rem] font-azeegle text-[3.5rem] font-semibold leading-[0.98] tracking-[-0.02em] md:text-[clamp(4rem,7.4vw,6.5rem)]">
              We keep Azania.
            </h1>
            <p className="mt-5 max-w-[30rem] text-lg leading-relaxed md:text-xl md:leading-relaxed">
              The lamps, the maps, the presses, the post. If it works, it’s probably ours.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5 sm:gap-3">
              <Link className={`${PILL} bg-azeegle-sea text-white hover:bg-azeegle-deep`} href="/maps" prefetch={false}>
                Open the map
              </Link>
              <a className={`${PILL} bg-white text-azeegle-sea hover:bg-azeegle-glow`} href="#papers">
                Read the papers
              </a>
            </div>
          </div>
          {rebels ? <Nobody className={TOWN} context={rebels} /> : null}
        </Watched>

        <Coverage towns={towns} />

        {gazette ? <Gov gazette={gazette} /> : null}

        <Business />

        {news ? <News href={news.href} items={news.items} /> : null}

        <section aria-labelledby="papers" className={news ? 'bg-white' : 'bg-azeegle-haze'}>
          <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
            <h2 className={H2} id="papers">
              In the papers
            </h2>
            <p className="mb-10 mt-5 max-w-xl text-lg leading-relaxed md:mb-12">
              The latest from the rest of the press.
            </p>
            <Newsstand papers={press} />
          </div>
        </section>

        <section aria-labelledby="company" className={news ? 'bg-azeegle-haze' : 'bg-white'}>
          <div className="mx-auto grid max-w-6xl items-center gap-x-20 gap-y-10 px-6 py-20 md:grid-cols-[auto_minmax(0,1fr)] md:py-28">
            <AzeegleSymbol className="h-40 w-40 text-azeegle-sea md:h-64 md:w-64" />
            <div className="max-w-xl">
              <h2 className={H2} id="company">
                It started with a lamp.
              </h2>
              <p className="mt-6 text-pretty text-lg leading-relaxed">
                Somebody had to keep a light on that first night, so we did. Then somebody had to draw the map, and run
                the presses, and see that the sun came up on time.
              </p>
              <p className="mt-4 text-lg leading-relaxed">Nobody has ever asked us to stop. We would remember.</p>
              <p className="mt-4 text-lg leading-relaxed">
                These days the lamp is Azeegle Holding, and the Holding owns the rest.{' '}
                <Link className="font-medium text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4 hover:decoration-azeegle-sea" href={companyHref(HOLDING.slug)} prefetch={false}>
                  It’s all in the register
                </Link>
                , which is also ours.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-azeegle-sky bg-azeegle-haze text-[15px]">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
            <ul className="-my-1.5 flex flex-wrap gap-x-6">
              {links.map((link) => (['Maps', 'Business', 'Pass', 'News'].includes(link.label) ? { ...link, label: `Azeegle ${link.label}` } : link)).map((link) => (
                <li key={link.href}>
                  <Link className="inline-block py-1.5 hover:text-azeegle-sea hover:underline" href={link.href} prefetch={false}>
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <FeedLink
                  className="py-1.5 hover:text-azeegle-sea hover:underline"
                  href={SITE_FEED_HREF}
                  title="Everything the nation publishes, as an RSS feed"
                >
                  All the papers by RSS
                </FeedLink>
              </li>
            </ul>
            <p>© {new Date().getFullYear()} Azeegle Holding. All rights reserved, yours included.</p>
          </div>
          <p className="mt-7 border-t border-azeegle-sky pt-6 leading-relaxed">
            Azeegle is a fictional company from the Nation of Azania, a Minecraft nation on the Rulercraft server. It has
            nothing to do with any real company.
          </p>
        </div>
      </footer>
    </div>
  )
}
