import Link from 'next/link'

import { FeedLink } from '@/components/site/FeedLink'
import { archiveHref, contextHref, feedHref, type SiteNav } from '@/lib/site'

import { Fold } from './Marks'
import { AzeegleForm } from './OtherSide'

const LINK =
  'underline decoration-aniline-500/50 underline-offset-4 hover:decoration-aniline-700 hover:decoration-2'

/**
 * The foot of the page is the sheet turned over: the Azeegle form it was
 * printed on the back of, in Azeegle's own cheerful blue, and beside it, in
 * the paper's violet, what the paper has to say for itself.
 */
export function Colophon({ nav }: { nav: SiteNav }) {
  const { top } = nav
  const paper = [
    { href: contextHref(top), label: 'The board' },
    ...nav.sections,
    { href: archiveHref(top), label: 'Back issues', prefetch: false },
    ...nav.pages,
  ]
  return (
    <footer className="mt-20">
      <Fold at="foot" />
      <div className="bg-stock-back">
        <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <figure>
            {/* Azeegle's own ink, on Azeegle's own paper: the only thing here not printed at night. */}
            <AzeegleForm className="text-[#3f5f9e]" />
            <figcaption className="mt-5 max-w-md text-[13px] leading-normal">
              The other side of this sheet. Azeegle prints so many of these that nobody misses a few
              thousand.
            </figcaption>
          </figure>
          <div>
            <p className="font-stencil text-4xl font-extrabold uppercase leading-none text-aniline-700">
              {top.name}
            </p>
            <p className="mt-4 max-w-lg leading-relaxed">
              Written, printed and folded by people who live here. There is no office, and the
              machine does not exist. If this reached you, somebody trusted you with it.
            </p>
            <p className="mt-3 max-w-lg font-bold leading-relaxed">
              Not powered by Azeegle. Powered by a hand crank.
            </p>
            <div className="mt-8 grid gap-8 text-[15px] sm:grid-cols-2">
              <nav aria-label="This paper">
                <p className="font-bold">In this paper</p>
                <ul className="mt-2 space-y-1.5">
                  {paper.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} prefetch={link.prefetch} className={LINK}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <FeedLink
                      href={feedHref(top)}
                      className={LINK}
                      title={`${top.name} as an RSS feed`}
                    >
                      RSS feed
                    </FeedLink>
                  </li>
                </ul>
              </nav>
              <nav aria-label="Elsewhere on the site">
                <p className="font-bold">What Azeegle would rather you read</p>
                <ul className="mt-2 space-y-1.5">
                  {nav.elsewhere.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className={LINK}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href="/maps" className={LINK}>
                      Azeegle Maps
                    </Link>
                  </li>
                  <li>
                    <Link href="/admin" prefetch={false} className={LINK}>
                      Registry (Admin)
                    </Link>
                  </li>
                </ul>
              </nav>
            </div>
            <p className="mt-10 text-[13px]">No rights reserved. Copy it by hand, or by heart.</p>
            {/* The one line out of character, for whoever was sent a link and nothing else. */}
            <p className="mt-2 text-[13px]">
              Fiction, from the Nation of Azania on the Rulercraft Minecraft server. Azeegle isn’t a
              real company either.
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
