'use client'

import Link from 'next/link'

import { TryAgain } from '@/components/site/TryAgain'

type Props = { error: Error & { digest?: string }; unstable_retry: () => void }

/**
 * Said in the panel when its page failed in the browser, for a script that
 * broke or never arrived, with the map still there to use. (The map's pages
 * are all kept in the cache, and one the server can't make is answered with
 * src/pages/500.tsx in place of the map and all, not with this.)
 */
export default function PanelError({ error, unstable_retry }: Props) {
  return (
    <div className="px-4 py-8 text-center">
      <p className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-saffron-600">
        Fog on the map
      </p>
      <h1 className="mt-2 text-balance font-display text-2xl text-sea-950">This page didn’t open.</h1>
      <p className="mt-2 text-pretty text-sm leading-relaxed text-ink-500">
        Something went wrong on the way. Trying again nearly always clears it, and the map itself
        still works.
      </p>
      <TryAgain
        className="mt-5 bg-sea-800 px-4 py-2 text-[14px] font-semibold tracking-wide text-sand-50 transition-colors hover:bg-sea-700 aria-disabled:cursor-progress aria-disabled:opacity-70"
        error={error}
        noteClassName="mt-4 text-pretty text-sm leading-relaxed text-ink-700"
        retry={unstable_retry}
      />
      <Link
        className="mx-auto mt-4 block w-fit text-sm font-semibold text-sea-700 hover:text-sea-900"
        href="/maps"
        prefetch={false}
      >
        ← Back to the map
      </Link>
    </div>
  )
}
