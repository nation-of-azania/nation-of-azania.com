import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import type { Article } from '@/payload-types'

/**
 * A paper that writes about its owner says so. Azeegle owns The Azanian
 * Times (src/components/azeegle), so a story that names it, in its title,
 * its dek or anywhere in its text, carries this line under it; any other
 * story has none. Worked out as the page is made, from what's published.
 */

const names = (article: Pick<Article, 'title' | 'excerpt' | 'content'>): boolean =>
  /azeegle/i.test([article.title, article.excerpt, JSON.stringify(article.content)].join(' '))

export function OwnerNote({
  article,
  paper,
  className,
}: {
  article: Pick<Article, 'title' | 'excerpt' | 'content'>
  /** The paper's name. */
  paper: string
  className?: string
}) {
  if (!names(article)) return null
  return (
    <p className={cn('flex items-center gap-2 text-sm italic text-news-500', className)}>
      <span aria-hidden="true" className="h-px w-4 shrink-0 bg-lagoon-500" />
      <span>
        <Link href="/" prefetch={false} className="underline-offset-4 hover:text-news-900 hover:underline">
          Azeegle
        </Link>{' '}
        owns {paper}.
      </span>
    </p>
  )
}
