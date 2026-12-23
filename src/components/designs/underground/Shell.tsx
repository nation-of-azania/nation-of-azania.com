import type { CSSProperties } from 'react'

import { cn } from '@/blocks/components/shared'
import { Colophon } from '@/components/underground/Colophon'
import { inkVars } from '@/components/underground/inks'
import { Masthead } from '@/components/underground/Masthead'
import css from '@/components/underground/press.module.css'

import type { ShellProps } from '../types'

/**
 * The design's voice for pages that render inside the shell without knowing
 * it (the 404): its display face, title colour, accent and link colour.
 */
const VOICE = {
  '--design-display': 'var(--font-stencil)',
  '--design-weight': '800',
  '--design-ink': 'var(--color-aniline-700)',
  '--design-muted': 'var(--color-aniline-900)',
  '--design-accent': 'var(--color-aniline-700)',
  '--design-link': 'var(--color-aniline-700)',
  // A full stop struck under every letter, one after another, as on a typewriter.
  '--design-leader': 'radial-gradient(circle closest-side, currentColor 90%, transparent) 0 / 1ch 3px',
  '--design-leader-pace': 'steps(14)',
} as CSSProperties

/**
 * Chrome for the underground press: any illegal paper, run off at night in
 * one violet ink and whichever second one there was, on the back of Azeegle's
 * own forms. What a paper lists hangs on a cork board, and the page is that
 * board (`data-board`); what is taken down to be read is a sheet, and the
 * page is that sheet, on the stock its type is printed on (`data-sheet`; both
 * in press.module.css). At the foot is a snapshot of one of the forms
 * (Colophon.tsx). The second ink is the paper's own (inks.ts).
 */
export function Shell({ nav, children }: ShellProps) {
  return (
    <div
      style={{ ...VOICE, ...inkVars(nav.top) }}
      className={cn(
        'flex min-h-screen flex-col overflow-x-clip font-typewriter text-[16px] text-aniline-900',
        css.sheet,
      )}
    >
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-aniline-700 focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <Masthead nav={nav} />
      <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <Colophon nav={nav} />
    </div>
  )
}
