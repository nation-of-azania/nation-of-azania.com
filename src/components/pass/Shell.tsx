import Link from 'next/link'
import type { ReactNode } from 'react'

import { AzeegleWordmark } from '@/components/azeegle/Wordmark'
import { PASS_PATH } from '@/pass/pass'

import { Inks } from './Inks'

import './pass.css'

/**
 * The frame of Azeegle Pass's pages: the name, the ways on, and the small
 * print. The same for everyone, since the pages are cached: the pass on
 * them says whose it is itself.
 */

const NAV = [
  { href: PASS_PATH, label: 'My pass', short: 'My pass' },
  { href: '/maps', label: 'Azeegle Maps', short: 'Maps' },
]

export function PassShell({ children, at }: { children: ReactNode; at?: 'own' }) {
  return (
    <div className="az-pass flex min-h-screen flex-col overflow-x-clip bg-azeegle-sky">
      <Inks />
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-20 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-semibold"
        href="#main"
      >
        Skip to the page
      </a>
      <header>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-1 px-4 pt-4 sm:px-6 md:pt-6">
          <Link className="flex min-h-11 items-center text-azeegle-sea" href={PASS_PATH} prefetch={false}>
            <AzeegleWordmark className="h-7 w-auto md:h-9" product="Pass" productClassName="text-azeegle-ink" />
          </Link>
          <nav aria-label="Azeegle Pass">
            <ul className="-mx-2 flex text-[15px] font-semibold md:text-base">
              {NAV.map((link) => (
                <li key={link.href}>
                  <Link
                    aria-current={at === 'own' && link.href === PASS_PATH ? 'page' : undefined}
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
              {[{ href: '/', label: 'Azeegle' }, { href: PASS_PATH, label: 'Azeegle Pass' }, { href: '/maps', label: 'Azeegle Maps' }].map((link) => (
                <li key={link.href}>
                  <Link className="inline-flex min-h-11 items-center hover:text-azeegle-sea hover:underline" href={link.href} prefetch={false}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <p>Stamped only when you press. A date, never a time.</p>
          </div>
          <p className="mt-6 max-w-3xl border-t border-azeegle-sky pt-5 leading-relaxed">
            Azeegle Pass is part of a game: the roleplay of the Nation of Azania on the Rulercraft Minecraft server. Azeegle is made up, a pass is no
            document of any kind, and it gets you in nowhere. It’s for the fun of having been.
          </p>
        </div>
      </footer>
    </div>
  )
}
