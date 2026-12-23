import { titleSize } from '@/components/gazette/parts'
import { cn } from '@/blocks/components/shared'
import { Text } from '@/components/gazette/Text'
import { PreviewTools } from '@/components/PreviewTools'
import { Crest } from '@/components/site/Crest'
import { formatDate } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import { contextHref } from '@/lib/site'

import type { PageProps } from '../types'

/**
 * A standing page (About Azania): beside the yellow that says who Azania is,
 * under its crest. It carries no number, since it isn't in the record: it
 * says what holds today, and when it was last looked over.
 */
export function Page({ page, chain, draft }: PageProps) {
  const context = chain[chain.length - 1]
  const office = chain.length > 1 ? context : null
  return (
    <article className={cn('gz-paper gz-yellow gz-fill', titleSize(page.title))}>
      {draft ? <PreviewTools /> : null}
      <header className="gz-row gz-head gz-place">
        <div className="gz-side gz-sign">
          <Crest />
        </div>
        {office ? (
          <p className="gz-kind">
            <Link className="gz-link" href={contextHref(office)}>
              {office.name}
            </Link>
          </p>
        ) : null}
        <h1 className="gz-title">{page.title}</h1>
      </header>
      <Text content={page.content} />
      <div className="gz-row gz-foot">
        <p className="gz-main gz-fine">
          Last changed on <time dateTime={page.updatedAt}>{formatDate(page.updatedAt)}</time>.
        </p>
      </div>
    </article>
  )
}
