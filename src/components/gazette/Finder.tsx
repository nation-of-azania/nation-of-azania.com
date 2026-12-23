import { cn } from '@/blocks/components/shared'
import { Link } from '@/components/site/Link'
import { TYPE_LABELS, type ArticleType } from '@/contexts/designs'
import { archiveHref } from '@/lib/site'
import type { Context } from '@/payload-types'

/**
 * Finding an entry: a plain form that opens the register with what was
 * asked, and the types to choose from, each a link to the register with
 * that filter. Nothing here is script; the register is rendered for every
 * reader who asks (src/app/(frontend)/[top]/articles/page.tsx).
 */

export function Find({ top, type, query }: { top: Context; type?: ArticleType | null; query?: string | null }) {
  return (
    <form action={archiveHref(top)} className="gz-find" role="search">
      <label htmlFor="find-entry">Find an entry</label>
      <div>
        <input
          className="gz-field"
          defaultValue={query ?? undefined}
          enterKeyHint="search"
          id="find-entry"
          maxLength={100}
          name="q"
          placeholder="Title, number or year"
          type="search"
        />
        <button className="gz-button" type="submit">
          Find
        </button>
      </div>
      {type ? <input name="type" type="hidden" value={type} /> : null}
    </form>
  )
}

type KindsProps = {
  top: Context
  /** The types in use, with how many entries there are of each. */
  counts: { type: ArticleType; count: number }[]
  total: number
  /** The register's own filters: the one in force is marked, and the search is kept. Absent on the front. */
  here?: { type: ArticleType | null; query: string | null }
}

export function Kinds({ top, counts, total, here }: KindsProps) {
  // One kind is no choice.
  if (counts.length < 2 && !here?.type) return null
  const all = [{ type: null, label: 'All kinds', count: total }, ...counts.map(({ type, count }) => ({ type, label: TYPE_LABELS[type], count }))]
  return (
    <nav aria-label="Kinds of entry">
      <ul className="gz-kinds">
        {all.map((kind) => (
          <li key={kind.label}>
            <Link
              aria-current={here && here.type === kind.type ? 'page' : undefined}
              className={cn('gz-button', !here && kind.type === null && 'gz-on')}
              href={archiveHref(top, kind.type, 1, here?.query)}
            >
              {kind.label} {kind.count.toLocaleString('en-GB')}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
