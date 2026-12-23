import Link from 'next/link'
import type { ReactNode } from 'react'

import { BUSINESS_PATH, DESK_PATH } from '@/business/rules'
import { AzeegleWordmark } from '@/components/azeegle/Wordmark'

import './business.css'

/**
 * The frame of every page of Azeegle Business: the name, three ways on, and
 * the small print. The same for everyone, signed in or not, since the
 * register's pages are cached: the desk says who's at it itself. The
 * footer says, once and plainly, that this is part of a game.
 */

const NAV = [
  { href: BUSINESS_PATH, label: 'The register', short: 'Register' },
  { href: DESK_PATH, label: 'Your desk', short: 'Desk' },
  { href: '/maps', label: 'Azeegle Maps', short: 'Maps' },
]

export function BusinessShell({ children, at }: { children: ReactNode; at?: 'register' | 'desk' }) {
  const current = at === 'register' ? BUSINESS_PATH : at === 'desk' ? DESK_PATH : null
  return (
    <div className="az-biz flex min-h-screen flex-col overflow-x-clip bg-white">
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-20 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-semibold"
        href="#main"
      >
        Skip to the page
      </a>
      <header className="bg-azeegle-sky">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-1 px-4 pt-4 sm:px-6 md:pt-6">
          <Link className="flex min-h-11 items-center text-azeegle-sea" href={BUSINESS_PATH} prefetch={false}>
            <AzeegleWordmark className="h-7 w-auto md:h-9" product="Business" productClassName="text-azeegle-ink" />
          </Link>
          <nav aria-label="Azeegle Business">
            <ul className="-mx-2 flex text-[15px] font-semibold md:text-base">
              {NAV.map((link) => (
                <li key={link.href}>
                  <Link
                    aria-current={link.href === current ? 'page' : undefined}
                    className="flex min-h-11 items-center rounded-full px-2.5 transition-colors hover:text-azeegle-sea aria-[current=page]:underline aria-[current=page]:decoration-azeegle-lamp aria-[current=page]:decoration-[3px] aria-[current=page]:underline-offset-[6px] md:px-3.5"
                    href={link.href}
                    prefetch={false}
                  >
                    <span className="sm:hidden">{link.short}</span>
                    <span className="hidden sm:inline">{link.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="flex-1" id="main">
        {children}
      </main>
      <footer className="border-t border-azeegle-sky bg-azeegle-haze text-[15px]">
        <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-3">
            <ul className="-my-1.5 flex flex-wrap gap-x-6">
              {[{ href: '/', label: 'Azeegle' }, ...NAV.slice(0, 2), { href: '/maps', label: 'Azeegle Maps' }].map((link) => (
                <li key={link.href}>
                  <Link className="inline-flex min-h-11 items-center hover:text-azeegle-sea hover:underline" href={link.href} prefetch={false}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <p>The Government registers. Azeegle keeps the filing cabinet.</p>
          </div>
          <p className="mt-6 max-w-3xl border-t border-azeegle-sky pt-5 leading-relaxed">
            Azeegle Business is part of a game: the roleplay of the Nation of Azania on the Rulercraft Minecraft server.
            Azeegle and the companies here are made up, nobody can buy or sell anything on these pages, and nothing on
            them is real money.
          </p>
        </div>
      </footer>
    </div>
  )
}

/** The wavy ground under a sky band, the sun rising behind it at the right. Put it before the band's content, which stands on it. */
export function Ground({ className = 'h-12 md:h-16' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`absolute inset-x-0 bottom-0 ${className}`}>
      <div className="absolute bottom-[30%] right-[max(1.5rem,calc(50%-33rem))] aspect-[2/1] h-[115%] rounded-t-full bg-azeegle-lamp" />
      <svg className="absolute inset-0 block h-full w-full" preserveAspectRatio="none" viewBox="0 0 1200 80">
        <path d="M0 80V52C200 30 420 62 640 46C860 30 1000 58 1200 42V81H0Z" fill="#fff" />
      </svg>
    </div>
  )
}
