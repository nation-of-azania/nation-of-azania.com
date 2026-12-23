import type { CSSProperties } from 'react'

import { Footer, Header } from '@/components/news/Chrome'
import { InkFilter } from '@/components/news/Stamp'
import { slotVars } from '@/components/styles/slots'

import type { ShellProps } from '../types'

/** The design's voice for pages that render inside the shell without knowing it (the 404, a draft's note). */
const VOICE = {
  '--design-display': 'var(--font-azeegle)',
  '--design-weight': '500',
  '--design-ink': 'var(--color-azeegle-ink)',
  '--design-muted': 'var(--color-azeegle-mute)',
  '--design-accent': 'var(--color-azeegle-sea)',
  '--design-link': 'var(--color-azeegle-sea)',
  '--seal-ink': 'var(--color-azeegle-sea)',
  '--font-label': 'var(--font-body)',
} as CSSProperties

/**
 * Chrome for Azeegle News (/news): a product of the company that keeps
 * Azania, like its maps. It gathers three kinds of news and never lets
 * them be mistaken for one another (src/components/news/parts.tsx): its
 * own branches, one for each nation, where licensed firms from abroad
 * write; links away to firms' own websites; and The Azanian Times.
 * Everything is Azeegle's but one thing: the stamp on an article, which is
 * the Government's, in its own face and ink. The crest is nowhere.
 */
export function Shell({ nav, children }: ShellProps) {
  return (
    <div
      className="flex min-h-screen flex-col bg-azeegle-haze font-body text-azeegle-ink selection:bg-azeegle-sea selection:text-white [&_:focus-visible]:outline-azeegle-ink"
      style={{ ...VOICE, ...slotVars('hub') }}
    >
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-azeegle-sea focus:px-4 focus:py-2 focus:text-white"
        href="#content"
      >
        Skip to content
      </a>
      <InkFilter />
      <Header nav={nav} />
      <main className="flex flex-1 flex-col focus:outline-none [&>*]:w-full" id="content" tabIndex={-1}>
        {children}
      </main>
      <Footer nav={nav} />
    </div>
  )
}
