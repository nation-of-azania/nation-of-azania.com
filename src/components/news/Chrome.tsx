import Link from 'next/link'

import { AzeegleWordmark } from '@/components/azeegle/Wordmark'
import { AccountLink } from '@/components/site/AccountLink'
import { FeedLink } from '@/components/site/FeedLink'
import { Link as SiteLink } from '@/components/site/Link'
import { NavLink } from '@/components/site/NavLink'
import { archiveHref, contextHref, feedHref, type SiteNav } from '@/lib/site'
import { WHO_MAY_WRITE } from '@/press/words'

import { COLUMN, NewsEmblem } from './parts'

/**
 * Azeegle News's header and footer: the company's, as on its front page
 * and its maps. The name, the few places there are, and no search box:
 * Azeegle has already looked.
 */

const NAV = 'block rounded-full px-2.5 py-2 md:px-3 font-semibold transition-colors hover:text-azeegle-sea aria-[current]:bg-azeegle-haze aria-[current]:text-azeegle-sea'

export function Header({ nav }: { nav: SiteNav }) {
  const front = contextHref(nav.top)
  return (
    <header className="border-b border-azeegle-sky bg-white">
      <div className={`${COLUMN} flex flex-wrap items-center justify-between gap-x-8 gap-y-1 py-3 md:py-4`}>
        <Link className="flex items-center gap-2.5 py-1 text-azeegle-sea" href={front} prefetch={false}>
          <NewsEmblem className="h-9 w-9 md:h-10 md:w-10" />
          <AzeegleWordmark className="h-[26px] w-auto md:h-[30px]" product="News" productClassName="text-azeegle-ink" />
        </Link>
        <nav aria-label="Azeegle News" className="-mx-2.5 max-w-full md:-mx-3">
          <ul className="flex flex-wrap items-center text-[14px] sm:text-[15px] md:text-base">
            <li>
              <NavLink className={NAV} exact href={front}>
                Latest
              </NavLink>
            </li>
            <li>
              <SiteLink className={NAV} href={archiveHref(nav.top)}>
                Branches’ articles
              </SiteLink>
            </li>
            <li>
              <NavLink className={NAV} href={`${front}/${WHO_MAY_WRITE.slug}`}>
                Who may write
              </NavLink>
            </li>
            <li>
              <AccountLink className={`${NAV} max-w-[9rem] truncate`} />
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}

const FOOT_LINK = 'inline-block py-1.5 hover:text-azeegle-sea hover:underline'

export function Footer({ nav }: { nav: SiteNav }) {
  return (
    <footer className="border-t border-azeegle-sky bg-white text-[15px] text-azeegle-ink">
      <div className={`${COLUMN} py-10`}>
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
          <ul className="-my-1.5 flex flex-wrap gap-x-6">
            <li>
              <Link className={FOOT_LINK} href="/" prefetch={false}>
                Azeegle
              </Link>
            </li>
            <li>
              <Link className={FOOT_LINK} href="/maps" prefetch={false}>
                Azeegle Maps
              </Link>
            </li>
            {nav.elsewhere.map((link) => (
              <li key={link.href}>
                <Link className={FOOT_LINK} href={link.href} prefetch={false}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <FeedLink className={FOOT_LINK} href={feedHref(nav.top)} title="The branches’ articles as an RSS feed">
                The branches by RSS
              </FeedLink>
            </li>
          </ul>
          <p>© {new Date().getFullYear()} Azeegle. We read it so you can too.</p>
        </div>
        <p className="mt-7 max-w-[60rem] border-t border-azeegle-sky pt-6 leading-relaxed">
          Articles in a branch and links to a firm’s website speak for the firm that wrote them: not for Azania, not for
          Azeegle and not for the firm’s nation. Azeegle is a fictional company from the Nation of Azania, a Minecraft
          nation on the Rulercraft server. It has nothing to do with any real company.
        </p>
      </div>
    </footer>
  )
}
