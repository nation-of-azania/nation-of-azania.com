import { FeedLink } from '@/components/site/FeedLink'
import { Link } from '@/components/site/Link'
import { archiveHref, contextHref, feedHref, type SiteNav } from '@/lib/site'

import { COLUMN } from './Masthead'
import { Seal } from './Seal'

const LINK = 'underline-offset-4 hover:underline'

/** Who prints it, and who owns it. */
const copyright = (nav: SiteNav) => `© ${new Date().getFullYear()} ${nav.top.name}`

const Owner = () => (
  <Link className={LINK} href="/business/the-azanian-times" prefetch={false}>
    An Azeegle company
  </Link>
)

/**
 * The footer of the front page and the pages that list stories: the seal of
 * independence, the statement of it, and the way to everything else.
 */
export function FrontFooter({ nav }: { nav: SiteNav }) {
  return (
    <footer className="bg-cinnabar text-white">
      <div className={`${COLUMN} pb-[26px] pt-[30px] md:pb-10 md:pt-12`}>
        <div className="flex flex-wrap items-center gap-x-11 gap-y-3 md:gap-y-8">
          <Seal className="hidden h-[172px] w-[172px] shrink-0 md:block" />
          <div className="min-w-0 grow basis-[280px] md:basis-[420px]">
            <h2 className="font-nameplate text-[34px] font-bold leading-none md:text-[40px]">
              Statement of independence
            </h2>
            <p className="mt-3 max-w-[620px] font-story text-[19px] leading-[1.42] md:text-[21px]">
              {nav.top.name} is wholly independent. It is also wholly owned by Azeegle, which has read this
              statement and finds it balanced.
            </p>
          </div>
          <nav aria-label="Footer" className="basis-full lg:basis-[200px]">
            <ul className="flex flex-wrap gap-x-[22px] lg:flex-col [&_a]:py-2.5 [&_a]:inline-block lg:[&_a]:py-[3.5px]">
              <li className="hidden md:block">
                <Link className={LINK} href={contextHref(nav.top)}>
                  Front page
                </Link>
              </li>
              <li className="hidden md:block">
                <Link className={LINK} href={archiveHref(nav.top)}>
                  Archive
                </Link>
              </li>
              <li>
                <Link className={LINK} href="/maps">
                  Azeegle Maps
                </Link>
              </li>
              {nav.elsewhere.map((link) => (
                <li key={link.href}>
                  <Link className={LINK} href={link.href}>
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <FeedLink className={LINK} glyphClassName="hidden" href={feedHref(nav.top)} title={`${nav.top.name} as an RSS feed`}>
                  RSS feed
                </FeedLink>
              </li>
            </ul>
          </nav>
        </div>
        <p className="mt-3.5 flex flex-wrap gap-x-1 border-t border-cinnabar-line pt-4 md:justify-between md:gap-x-6 text-[14px] md:mt-9">
          <span>
            {copyright(nav)}
            <span className="md:hidden">.</span>
          </span>
          <span>
            <Owner />
            <span className="md:hidden">.</span>
          </span>
        </p>
      </div>
    </footer>
  )
}

/** The footer under a story and everything else inside the paper: its name, and who owns it. */
export function PageFooter({ nav }: { nav: SiteNav }) {
  return (
    <footer className="bg-cinnabar text-white">
      <div className={`${COLUMN} flex flex-wrap items-center justify-between gap-x-8 gap-y-2.5 py-[26px]`}>
        <Link className="font-nameplate text-[32px] font-bold leading-none" href={contextHref(nav.top)}>
          {nav.top.name}
        </Link>
        <p>
          {copyright(nav)}. <Owner />.
        </p>
      </div>
    </footer>
  )
}
