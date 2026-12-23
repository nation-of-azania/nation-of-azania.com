import { Find, Kinds } from '@/components/gazette/Finder'
import { Rows } from '@/components/gazette/parts'
import { Crest } from '@/components/site/Crest'
import { Link } from '@/components/site/Link'
import { TYPE_LABELS } from '@/contexts/designs'
import { archiveHref, contextHref } from '@/lib/site'

import type { ArchiveProps } from '../types'

/** What the register says when it has no entry to show. */
function empty({ page, type, register }: ArchiveProps): string {
  if (register?.query) {
    return `Nothing in the register answers to “${register.query}”${type ? ` among the entries of the type ${TYPE_LABELS[type].toLowerCase()}` : ''}.`
  }
  if (page > 1) return 'The register doesn’t go back that far.'
  return type ? 'No entry of this type has been published yet.' : 'Nothing has been entered into the record yet.'
}

/**
 * The register: every entry, by year and number, filtered by type and
 * searched by title, number, year or office. The filters and the page are
 * in the address, so any view of it can be sent to someone.
 */
export function Archive(props: ArchiveProps) {
  const { top, page, type, register } = props
  if (!register) return null
  const { tree, query, entries, counts, total, pages } = register
  const href = (to: number) => archiveHref(top, type, to, query)
  return (
    <div className="gz-paper gz-orange gz-fill">
      <header className="gz-row gz-tools gz-register">
        <div className="gz-side">
          <Crest />
        </div>
        <div className="gz-main">
          <div className="gz-cols">
            <h1 className="gz-title">Register</h1>
            <Find key={query} query={query} top={top} type={type} />
          </div>
          <Kinds counts={counts} here={{ type, query }} top={top} total={total} />
          {query && entries.length ? (
            <p className="gz-caption">
              Entries for “{query}”.{' '}
              <Link className="gz-link gz-strong" href={archiveHref(top, type)}>
                Show them all
              </Link>
            </p>
          ) : null}
        </div>
      </header>
      {entries.length ? (
        <Rows entries={entries} home={top.name} tree={tree} />
      ) : (
        <div className="gz-row">
          <div className="gz-main">
            <p className="gz-excerpt">{empty(props)}</p>
            <p className="gz-caption">
              <Link className="gz-link gz-strong gz-tap" href={query || type || page > 1 ? archiveHref(top) : contextHref(top)}>
                {query || type || page > 1 ? 'Show the whole register' : 'Return to the front page'}
              </Link>
            </p>
          </div>
        </div>
      )}
      <div className="gz-row">
        <div className="gz-main">
          {pages > 1 && entries.length ? (
            <nav aria-label="Pages of the register" className="gz-pages">
              {page > 1 ? (
                <Link className="gz-button" href={href(page - 1)} rel="prev">
                  Newer entries
                </Link>
              ) : null}
              {page < pages ? (
                <Link className="gz-button" href={href(page + 1)} rel="next">
                  Older entries
                </Link>
              ) : null}
              <span>
                Page {page} of {pages}
              </span>
            </nav>
          ) : (
            <div className="gz-pages" />
          )}
        </div>
      </div>
    </div>
  )
}
