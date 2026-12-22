import Link from 'next/link'

import type { Paper } from '@/lib/azeegle'

import { Sheet } from './Newsstand'
import { AzeegleWordmark } from './Wordmark'

/**
 * Azeegle Gov on the front page: the company's branch for the Government,
 * with the public service it runs, the Azania Gazette, beside it. The
 * Gazette's words are the Government's and it keeps its own dress.
 */
export function Gov({ gazette }: { gazette: Paper }) {
  return (
    <section aria-labelledby="gov" className="bg-white">
      <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-6 py-20 md:py-28 lg:grid-cols-2 lg:items-center">
        <div className="max-w-xl">
          <AzeegleWordmark className="h-8 w-auto text-azeegle-sea" product="Gov" productClassName="text-azeegle-ink" />
          <h2
            className="mt-7 text-balance font-azeegle text-[2.5rem] font-medium leading-[1.05] tracking-[-0.01em] md:text-5xl"
            id="gov"
          >
            The Government decides. We help.
          </h2>
          <p className="mt-5 text-lg leading-relaxed">
            Azeegle Gov runs the Azania Gazette, the nation’s official record. Every word in it is the Government’s. The
            paper, the ink and the press are ours.
          </p>
          <Link
            className="mt-8 inline-flex h-12 items-center rounded-full bg-azeegle-sea px-6 font-azeegle text-lg font-medium text-white transition-colors hover:bg-azeegle-deep focus-visible:outline-azeegle-ink"
            href={gazette.href}
            prefetch={false}
          >
            Read the Gazette
          </Link>
        </div>
        <Sheet paper={gazette} />
      </div>
    </section>
  )
}
