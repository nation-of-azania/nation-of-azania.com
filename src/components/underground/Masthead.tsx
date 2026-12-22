import Link from 'next/link'
import type { CSSProperties } from 'react'

import { cn } from '@/blocks/components/shared'
import { AccountLink } from '@/components/site/AccountLink'
import { Emblem } from '@/components/site/Emblem'
import { NavLink } from '@/components/site/NavLink'
import { archiveHref, contextHref, emblemOf, type SiteNav } from '@/lib/site'

import { Fold, Register } from './Marks'
import css from './press.module.css'

/** How many characters the longest line takes when a name is set on `lines` lines, broken between words. */
function longestLine(name: string, lines: number): number {
  const words = name.trim().split(/\s+/)
  let best = name.length
  const place = (from: number, left: number, longest: number) => {
    if (longest >= best) return
    if (left === 1) {
      best = Math.min(best, Math.max(longest, words.slice(from).join(' ').length))
      return
    }
    for (let to = from + 1; to < words.length; to += 1) {
      place(to, left - 1, Math.max(longest, words.slice(from, to).join(' ').length))
    }
  }
  place(0, Math.min(lines, words.length), 0)
  // A very short name isn't blown up past the sheet's own height.
  return Math.max(best, 6)
}

/**
 * The size a name is cut at (press.module.css → .name): on a wide sheet one
 * line of it, two when it is long; on a phone one line more, so it stays big.
 */
export const nameVars = (name: string): CSSProperties => {
  const wide = name.length > 24 ? 2 : 1
  return {
    '--set-wide': longestLine(name, wide),
    '--set-narrow': longestLine(name, name.length > 10 ? wide + 1 : wide),
  } as CSSProperties
}

/**
 * An underground paper's head: a line that says whose approval it lacks, the
 * paper's name stencilled across the board or the sheet in both inks, its emblem and its
 * line beneath, and what else there is to read. Nothing here is any one
 * paper's: name, emblem, tagline and second ink all come from the context.
 */
export function Masthead({ nav }: { nav: SiteNav }) {
  const { top } = nav
  const home = contextHref(top)
  const links = [
    { href: home, label: 'The board', exact: true },
    ...nav.sections.map((link) => ({ ...link, exact: false })),
    { href: archiveHref(top), label: 'Back issues', exact: false, prefetch: false },
    ...nav.pages.map((link) => ({ ...link, exact: true })),
  ]
  return (
    <header>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 text-[13px] sm:px-6">
        <p className="min-w-0 truncate">Not approved by Azeegle</p>
        <nav
          aria-label="Elsewhere"
          className="flex shrink-0 items-center gap-x-5 whitespace-nowrap"
        >
          {nav.elsewhere.length > 0 ? (
            <span className="hidden items-center gap-x-5 md:flex">
              <span>What Azeegle would rather you read:</span>
              {nav.elsewhere.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="underline underline-offset-4 hover:decoration-2"
                >
                  {link.label}
                </Link>
              ))}
            </span>
          ) : null}
          <Link href="/maps" className="underline underline-offset-4 hover:decoration-2">
            Maps
          </Link>
          <AccountLink className="underline underline-offset-4 hover:decoration-2" />
        </nav>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-1 sm:px-6">
        <div className={css.plate}>
          <Link
            href={home}
            style={nameVars(top.name)}
            className={cn(
              'block text-balance pt-2 font-stencil font-extrabold uppercase leading-[0.86] text-aniline-700',
              css.name,
              css.overprint,
              css.worn,
            )}
          >
            {top.name}
          </Link>
        </div>
        <div className="mt-3 flex items-center gap-4">
          <Emblem media={emblemOf([top])} size={56} className={css.emblem} />
          {top.tagline ? (
            <p className="min-w-0 max-w-2xl font-bold leading-snug">{top.tagline}</p>
          ) : null}
          <p className="ml-auto hidden shrink-0 text-[13px] sm:block">Price: pass it on</p>
          <Register className="max-sm:ml-auto" />
        </div>
      </div>

      <nav aria-label="Sections" className="mt-3">
        <ul className="no-scrollbar mx-auto flex max-w-6xl items-stretch gap-x-3 overflow-x-auto px-4 text-[15px] sm:px-6">
          {links.map((link) => (
            <li key={link.href} className="shrink-0">
              <NavLink
                href={link.href}
                exact={link.exact}
                prefetch={link.prefetch}
                className="block px-2.5 py-1.5 underline decoration-aniline-500/50 underline-offset-4 first:-ml-2.5 hover:decoration-aniline-700 hover:decoration-2 aria-[current]:bg-aniline-700 aria-[current]:text-white aria-[current]:no-underline"
              >
                {link.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Fold at="head" />
    </header>
  )
}
