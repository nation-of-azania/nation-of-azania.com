'use client'

import { ContextHomeLink } from '@/components/site/ContextHomeLink'
import { TryAgain } from '@/components/site/TryAgain'

type Props = { error: Error & { digest?: string }; unstable_retry: () => void }

/**
 * A page of a paper that couldn't be made, within the paper's chrome: what
 * a reader already in the paper sees when they go on to its archive, a
 * sanction list or a new article and the site's records don't answer (one
 * who comes straight to the page has no chrome yet, and sees ../error.tsx).
 * Like the 404 beside it, it can't know which design wraps it, and speaks
 * in the voice the shell sets as custom properties (--design-display,
 * --design-ink, …).
 */
export default function PageError({ error, unstable_retry }: Props) {
  return (
    <div className="moment mx-auto flex max-w-2xl flex-col items-center px-6 py-24 text-center md:py-32">
      <p className="moment-kind text-[11px] uppercase tracking-[0.24em] text-(--design-accent)">
        Briefly unavailable
      </p>
      <h1 className="moment-title mt-4 text-balance font-(family-name:--design-display) font-(--design-weight) text-4xl leading-tight text-(--design-ink) md:text-5xl">
        This page didn’t open.
      </h1>
      <p className="moment-words mt-5 max-w-md text-pretty text-(--design-muted)">
        The trouble is at our end, and it nearly always passes within seconds. Nothing has been
        taken down or lost.
      </p>
      <div className="moment-links mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
        <TryAgain
          className="moment-button bg-(--design-link) px-5 py-2.5 text-sm font-semibold tracking-wide text-white transition-colors hover:bg-(--design-ink) aria-disabled:cursor-progress aria-disabled:opacity-70"
          error={error}
          noteClassName="order-last w-full max-w-md text-pretty text-sm text-(--design-ink)"
          retry={unstable_retry}
        />
        <ContextHomeLink
          className="moment-link text-sm font-semibold text-(--design-link) underline decoration-(--design-accent) underline-offset-4 transition-colors hover:text-(--design-ink)"
          prefetch={false}
        >
          Return to the front page
        </ContextHomeLink>
      </div>
    </div>
  )
}
