'use client'

import { HarbourLight } from '@/components/site/HarbourLight'
import { LinkButton } from '@/components/site/LinkButton'
import { TryAgain } from '@/components/site/TryAgain'

type Props = { error: Error & { digest?: string }; unstable_retry: () => void }

/**
 * A page that couldn't be made for the reader who asked for it, because the
 * site's records didn't answer: a paper's archive, an article with no copy
 * in the cache, a resident's register, a shared draft. It wears no design:
 * a paper's chrome is read from the same records as its pages, and fails
 * first. The trouble nearly always passes at once, so it says to try again,
 * and never that there is no such page, which is the 404's to say.
 */
export default function PageError({ error, unstable_retry }: Props) {
  return (
    <div className="flex min-h-dvh flex-col text-center">
      {/* The page's own head may have gone with it, title and viewport both. */}
      <title>This page couldn’t be opened · Azania</title>
      <meta content="width=device-width, initial-scale=1" name="viewport" />
      <div aria-hidden="true" className="h-[3px] shrink-0 bg-flag-saffron" />
      <div aria-hidden="true" className="h-px shrink-0 bg-flag-coral" />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-6 pb-8 pt-[clamp(3rem,18vh,13rem)]">
        <p className="text-[11px] uppercase tracking-[0.24em] text-saffron-600">Harbour Notice</p>
        <h1 className="mt-4 text-balance font-display text-4xl leading-[1.15] text-sea-950 md:text-5xl md:leading-[1.15]">
          This page couldn’t be opened just now.
        </h1>
        <p className="mt-4 max-w-md text-pretty text-ink-500">
          The trouble is at our end, and it nearly always passes within seconds. Nothing has been
          lost.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <TryAgain
            className="inline-flex items-center justify-center border border-sea-800 bg-sea-800 px-5 py-2.5 text-sm font-semibold tracking-wide text-sand-50 transition-colors hover:border-sea-700 hover:bg-sea-700 aria-disabled:cursor-progress aria-disabled:opacity-70"
            error={error}
            noteClassName="order-last w-full max-w-md text-pretty text-sm text-ink-700"
            retry={unstable_retry}
          />
          <LinkButton href="/" prefetch={false} variant="outline">
            Return home
          </LinkButton>
        </div>
      </main>
      <HarbourLight className="block shrink-0" />
    </div>
  )
}
