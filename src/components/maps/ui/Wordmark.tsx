import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { AzeegleWordmark } from '@/components/azeegle/Wordmark'

/**
 * The maps' name, Azeegle Maps, as their maker sets it
 * (src/components/azeegle): at the map's top right on a wide screen, before
 * the search on a phone, and on the war view's dark sidebar
 * (`tone="dark"`), where it's set in sand. The sea of its letters turns to
 * whitewash in the dark appearance with the rest of the chrome (maps.css).
 * In an article's Map block it is the small mark in the corner (../Mark.tsx).
 */
export function Wordmark({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  const dark = tone === 'dark'
  return (
    <Link
      className={cn(
        'inline-flex shrink-0 items-center transition-colors focus-visible:outline-saffron-500',
        dark ? 'text-sand-50 hover:text-white' : 'text-azeegle-sea hover:text-sea-600',
        className,
      )}
      href="/maps"
    >
      <AzeegleWordmark
        className="h-[19px] w-auto"
        product="Maps"
        productClassName={dark ? 'text-sand-200/80' : 'text-ink-500'}
      />
    </Link>
  )
}
