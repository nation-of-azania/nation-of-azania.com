import Link from 'next/link'
import type { ReactNode } from 'react'

import { Crest } from '@/components/site/Crest'
import { FlagTick } from '@/components/site/FlagTick'

/** The pages at the door, beside the sign-in: a new account, and a way back into one. Kept short at the top, since a phone beside the game may have a walk to show. */
export function Entrance({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-sand-50 px-4 pb-16 pt-8 text-ink-900 sm:px-6 sm:pt-12">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex items-center gap-4 border-b border-sand-300 pb-5">
          <Crest className="h-12 w-auto shrink-0 text-sea-900" />
          <div className="min-w-0">
            <p className="flex items-center gap-2.5 text-[11px] uppercase tracking-[0.2em] text-saffron-600">
              <FlagTick />
              {eyebrow}
            </p>
            <h1 className="mt-1 font-display text-3xl leading-tight text-sea-950 md:text-4xl">{title}</h1>
          </div>
        </div>
        {children}
        <p className="mt-10 text-center">
          <Link className="text-xs uppercase tracking-[0.18em] text-sea-700 hover:text-sea-900" href="/">
            ← Return to Azania
          </Link>
        </p>
      </div>
    </main>
  )
}
