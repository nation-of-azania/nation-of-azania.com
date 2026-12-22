import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { AzeegleWordmark } from '@/components/azeegle/Wordmark'

/**
 * The small mark in the corner of a map shown elsewhere — an article's Map
 * block — that says what it is and opens Azeegle Maps at the same spot, as
 * an embedded map links to its maker. Whitewash on a hairline, so it reads
 * on any ground and never looks like part of the terrain; no blur behind
 * it, which would cost a repaint on every frame the map moves.
 */
export function MapsMark({ href, className }: { href: string; className?: string }) {
  return (
    <Link
      className={cn(
        'absolute bottom-2 right-2 z-10 inline-flex items-center border border-sand-300/80 bg-sand-50/95 px-2 py-1 text-azeegle-sea shadow-[0_1px_2px_rgba(22,25,31,0.12)] transition-colors hover:bg-sand-50 hover:text-sea-700 focus-visible:outline-saffron-500',
        className,
      )}
      href={href}
      title="Open on Azeegle Maps"
    >
      <AzeegleWordmark className="h-4 w-auto" product="Maps" />
    </Link>
  )
}
