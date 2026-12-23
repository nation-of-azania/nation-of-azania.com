import type { CSSProperties } from 'react'

import { slotVars } from '@/components/styles/slots'
import { AccountProvider, ByPage } from '@/components/times/Chrome'
import { FrontFooter, PageFooter } from '@/components/times/Footer'
import { FrontMasthead, PageMasthead } from '@/components/times/Masthead'
import { countArticles } from '@/lib/queries'
import { archiveHref, contextHref, getSiteTree, idsBelow } from '@/lib/site'

import type { ShellProps } from '../types'

/**
 * The design's voice for pages that render inside the shell without knowing
 * it (the 404, a draft's note, a sanction list): its display face, title
 * colour, accent and link colour, and Archivo for labels.
 */
const VOICE = {
  '--design-display': 'var(--font-news)',
  '--design-weight': '700',
  '--design-ink': 'var(--color-news-900)',
  '--design-muted': 'var(--color-news-500)',
  '--design-accent': 'var(--color-cinnabar)',
  '--design-link': 'var(--color-cinnabar)',
  '--seal-ink': 'var(--color-cinnabar)',
  // Square, as the mark that ends a story.
  '--design-leader': 'linear-gradient(90deg, transparent 2px, currentColor 2px 5px, transparent 5px) 0 / 7px round',
  '--font-label': 'var(--font-desk)',
} as CSSProperties

/**
 * Chrome for the Azanian Times (/times): a grand old paper of record, all
 * newsprint and black ink, with one red. It is proud of its independence and
 * proud of its owner, and says so on the front page and wherever its stories
 * are listed, in the masthead and the footer. Around a story it says nothing
 * but its name and whose company it is: what the paper reports is real, and
 * no joke may stand beside it. So the masthead and the footer come in a full
 * and a quiet version, chosen by the page (src/components/times/Chrome.tsx).
 */
export async function Shell({ nav, children }: ShellProps) {
  const tree = await getSiteTree()
  const front = contextHref(nav.top)
  // The edition: how many stories the paper has printed, its desks included.
  const edition = await countArticles(idsBelow(tree, nav.top))
  const desks = tree.descendants(nav.top.id).map((context) => contextHref(context))
  return (
    <div
      className="flex min-h-screen flex-col bg-news-50 font-desk text-[15px] leading-normal text-news-900 selection:bg-cinnabar selection:text-white [&_:focus-visible]:outline-news-900 [&_footer_:focus-visible]:outline-white"
      style={{ ...VOICE, ...slotVars('times') }}
    >
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-cinnabar focus:px-4 focus:py-2 focus:text-white"
        href="#content"
      >
        Skip to content
      </a>
      <AccountProvider>
        <ByPage at={[front]} full={<FrontMasthead edition={edition} nav={nav} />}>
          <PageMasthead nav={nav} />
        </ByPage>
      </AccountProvider>
      {/* A column, so that a styled story's sheet can reach the footer however short the story. */}
      <main className="flex flex-1 flex-col focus:outline-none [&>*]:w-full" id="content" tabIndex={-1}>
        {children}
      </main>
      <ByPage at={[front, archiveHref(nav.top), ...desks]} full={<FrontFooter nav={nav} />}>
        <PageFooter nav={nav} />
      </ByPage>
    </div>
  )
}
