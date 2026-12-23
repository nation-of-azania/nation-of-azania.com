import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import type { Article } from '@/payload-types'

/**
 * A paper that writes about its owner says so. Azeegle owns The Azanian
 * Times (src/business/azeegle.ts), so a story that names it, in its title,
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
    <p className={cn('border-t border-(--hairline) pt-3 text-(--story-quiet)', className)}>
      <Link className="underline underline-offset-4 hover:text-(--story-ink)" href="/business/the-azanian-times" prefetch={false}>
        Azeegle
      </Link>{' '}
      owns {paper}.
    </p>
  )
}
