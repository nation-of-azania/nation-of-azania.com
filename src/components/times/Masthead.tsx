import Link from 'next/link'
import type { CSSProperties } from 'react'

import { cn } from '@/blocks/components/shared'
import { NavLink } from '@/components/site/NavLink'
import { archiveHref, contextHref, type SiteNav } from '@/lib/site'

import { Account } from './Chrome'
import { Today } from './Today'

/** The paper's column: 1168px of it, with a margin either side. */
export const COLUMN = 'mx-auto w-full max-w-[1216px] px-[18px] md:px-6'

/** The front, the paper's desks in their order, the archive and its standing pages. */
const desksOf = (nav: SiteNav) => [
  { href: contextHref(nav.top), label: 'Front page', exact: true },
  ...nav.sections.map((link) => ({ ...link, exact: false })),
  // A story's address is under the archive's, but it isn't in it.
  { href: archiveHref(nav.top), label: 'Archive', exact: true, prefetch: false },
  ...nav.pages.map((link) => ({ ...link, exact: true })),
]

/**
 * The nameplate runs the width of the page, so its size follows the length
 * of the name: 1 for the seventeen letters of "The Azanian Times", which the
 * sizes below are drawn for, less for a longer one, down to where it is set
 * on several lines instead. Any other name gets a little room to spare, for
 * wide letters.
 */
const fitOf = (name: string): number =>
  name.length === 17 ? 1 : Math.min(1.1, Math.max(0.62, 16.2 / name.length))

const nameplate = (name: string): { style: CSSProperties; className: string } => ({
  style: { '--fit': fitOf(name).toFixed(3) } as CSSProperties,
  className: cn(
    'font-nameplate font-bold md:tracking-[-0.01em]',
    name.length > 27 ? 'text-balance' : 'whitespace-nowrap',
  ),
})

function Desks({ nav, className, linkClassName }: { nav: SiteNav; className: string; linkClassName: string }) {
  return (
    <nav aria-label="Desks" className="min-w-0">
      {/* On a phone the desks are one line that slides; wider, they take the lines they need. */}
      <ul className={cn('no-scrollbar flex overflow-x-auto font-semibold md:flex-wrap md:overflow-visible', className)}>
        {desksOf(nav).map((link) => (
          <li className="shrink-0" key={link.href}>
            <NavLink
              className={cn(
                'block border-b-[3px] border-transparent transition-colors hover:text-cinnabar focus-visible:-outline-offset-2 aria-[current]:border-cinnabar',
                linkClassName,
              )}
              exact={link.exact}
              href={link.href}
              prefetch={link.prefetch}
            >
              {link.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** One of the boxes beside the nameplate, where a paper swears to something. */
function Ear({ title, children, className }: { title: string; children: string; className?: string }) {
  return (
    <p className={cn('hidden border border-news-900 px-3 pb-[11px] pt-2.5 text-center md:block', className)}>
      <strong className="block text-[13px] font-bold text-cinnabar">{title}</strong>
      <span className="mt-[3px] block font-story text-[15px] leading-tight">{children}</span>
    </p>
  )
}

/**
 * The front page's masthead: the date and the way out along the top, the
 * nameplate between its ears, the red band, the desks. The ears stand under
 * the nameplate where there is no room beside it, and a phone leaves them
 * out. The nameplate is the front page's title.
 */
export function FrontMasthead({ nav, edition }: { nav: SiteNav; edition: number }) {
  const { style, className } = nameplate(nav.top.name)
  return (
    <header className={COLUMN}>
      <div className="flex items-baseline justify-between gap-x-6 py-3 text-[13px] text-news-500">
        <Today className="whitespace-nowrap" />
        <nav aria-label="Elsewhere">
          <ul className="flex flex-wrap justify-end gap-x-[18px] gap-y-1 text-news-900 md:gap-x-[22px]">
            <li>
              <Link className="transition-colors hover:text-cinnabar" href="/maps">
                Maps
              </Link>
            </li>
            {nav.elsewhere.map((link) => (
              <li className="hidden md:block" key={link.href}>
                <Link className="transition-colors hover:text-cinnabar" href={link.href}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Account className="block max-w-[140px] truncate transition-colors hover:text-cinnabar md:max-w-[220px]" />
            </li>
          </ul>
        </nav>
      </div>

      <div className="grid items-center gap-x-7 gap-y-5 border-t border-news-900 pb-3.5 pt-4 md:grid-cols-2 md:pb-5 md:pt-[26px] lg:grid-cols-[164px_minmax(0,1fr)_164px]">
        <h1
          className={cn(
            className,
            'text-center text-[length:calc(var(--fit)*(100vw-36px)*0.138)] leading-[0.9] md:col-span-2 md:text-[length:calc(var(--fit)*min((100vw-48px)*0.138,108px))] md:leading-[0.86] lg:order-2 lg:col-span-1 lg:text-[length:calc(var(--fit)*min((100vw-448px)/6.95,108px))]',
          )}
          style={style}
        >
          <Link className="block transition-colors hover:text-cinnabar" href={contextHref(nav.top)}>
            {nav.top.name}
          </Link>
        </h1>
        <Ear className="lg:order-1" title="Independent">
          The Chancellery reads this paper when you do.
        </Ear>
        <Ear className="lg:order-3" title="Disclosure">
          Owned by Azeegle, which never asks us anything.
        </Ear>
      </div>

      <p className="-mx-[18px] flex justify-between gap-x-6 bg-cinnabar px-[18px] py-[7px] text-[13.5px] font-semibold text-white md:mx-0 md:px-3.5 md:py-2 md:text-[14px]">
        <span>{nav.top.tagline || 'Independent of the Chancellery'}</span>
        <span className="hidden md:inline">The free press of Port Azania</span>
        {edition > 0 ? <span className="whitespace-nowrap">No. {edition}</span> : null}
      </p>

      <Desks
        className="gap-x-[22px] border-b border-news-900 md:gap-x-[30px]"
        linkClassName="pb-2 pt-[11px] md:pb-[9px] md:pt-3"
        nav={nav}
      />
    </header>
  )
}

/**
 * The masthead inside the paper, over a story, a desk or anything else: a
 * red rule, the name in small, the desks. It says nothing of itself; what
 * follows may be no place for it.
 */
export function PageMasthead({ nav }: { nav: SiteNav }) {
  return (
    <header className="border-t-[6px] border-cinnabar">
      <div className={COLUMN}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b border-news-900 pt-3 md:flex md:flex-wrap md:justify-between md:gap-x-8 md:pb-2.5">
          <Link
            className="font-nameplate text-[30px] font-bold leading-none transition-colors hover:text-cinnabar md:text-[42px]"
            href={contextHref(nav.top)}
          >
            {nav.top.name}
          </Link>
          <div className="contents md:flex md:gap-x-[26px]">
            <div className="order-last col-span-2 min-w-0">
              <Desks className="gap-x-[22px] md:gap-x-[26px]" linkClassName="pb-2 pt-[11px]" nav={nav} />
            </div>
            <Account className="max-w-[140px] truncate py-[11px] text-news-500 transition-colors hover:text-cinnabar md:order-last md:max-w-[220px]" />
          </div>
        </div>
      </div>
    </header>
  )
}
