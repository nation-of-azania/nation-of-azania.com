import Link from 'next/link'

import { archiveHref, feedHref, type SiteNav } from '@/lib/site'

import { Crest } from './Crest'
import { FeedLink } from './FeedLink'

/**
 * Deep-sea colophon with the crest, the national motto and site links. The
 * Gazette is the Government's, not Azeegle's: all it says of the company is
 * that its branch for the Government keeps the presses running, in the
 * Gazette's own ink, after the copyright.
 */
export function Footer({ nav }: { nav: SiteNav }) {
  const record = [
    { href: archiveHref(nav.top), label: 'The Gazette', prefetch: false },
    ...nav.sections,
    ...nav.pages,
  ]
  const elsewhere = [
    { href: '/maps', label: 'Azeegle Maps', prefetch: undefined },
    ...nav.elsewhere.map((link) => ({ ...link, prefetch: undefined })),
    { href: '/admin', label: 'Registry (Admin)', prefetch: false },
  ]
  const linkClass =
    'text-sand-200/85 transition-colors hover:text-saffron-200 focus-visible:outline-saffron-300'
  return (
    <footer className="mt-24 border-t border-saffron-400/70 bg-sea-950 text-sand-200">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <div className="flex flex-col gap-12 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <div className="flex items-center gap-3.5">
              <Crest className="h-11 w-auto shrink-0 text-saffron-300" />
              <div>
                <p className="font-mark text-lg uppercase leading-none tracking-[0.3em] text-sand-50">
                  Azania
                </p>
                <p className="mt-2 text-[11px] uppercase leading-none tracking-[0.22em] text-saffron-300">
                  Portus Omnibus
                </p>
              </div>
            </div>
            <p className="mt-6 text-sm leading-relaxed text-sand-200/80">
              Azania is a nation of the Rulercraft realm — a trading coast of sailors and
              builders, kept in order by the Chancellery and the Council, and in memory by this
              Gazette. Its motto, <span className="italic">portus omnibus</span>: a harbour for
              all.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-16 gap-y-10">
            <nav aria-label="The record">
              <p className="text-[11px] uppercase tracking-[0.2em] text-saffron-300">The Record</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {record.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} prefetch={link.prefetch} className={linkClass}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <nav aria-label="Elsewhere">
              <p className="text-[11px] uppercase tracking-[0.2em] text-saffron-300">Elsewhere</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {elsewhere.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} prefetch={link.prefetch} className={linkClass}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
        <div className="mt-12 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 border-t border-sand-200/15 pt-6 text-xs text-sand-200/60">
          <p>
            © {new Date().getFullYear()} The Nation of Azania. Powered by{' '}
            <Link
              href="/#gov"
              prefetch={false}
              className="underline-offset-4 transition-colors hover:text-sand-50 hover:underline focus-visible:outline-saffron-300"
            >
              Azeegle Gov
            </Link>
            .
          </p>
          {/* The whole Gazette, as a feed: beside the colophon, where a reader looks for how to follow a paper. */}
          <FeedLink
            href={feedHref(nav.top)}
            className="uppercase tracking-[0.2em] text-saffron-300 transition-colors hover:text-saffron-200 focus-visible:outline-saffron-300"
            title={`${nav.top.name} as an RSS feed`}
          >
            The Gazette by RSS
          </FeedLink>
        </div>
      </div>
    </footer>
  )
}
