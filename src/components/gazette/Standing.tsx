import { articleHref, formatDate, typeLabel } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import { enteredAt, type RegisterEntry } from '@/gazette/register'
import { people } from '@/gazette/words'
import { archiveHref } from '@/lib/site'
import type { Context } from '@/payload-types'

import type { SanctionListLink } from '../designs/types'

/** How many decrees in force are named beside the lead before the register takes over. */
const MOST = 6

/** What a list asks of people, for a front: the last paragraph of its description, which begins by saying what it is. */
const asks = (description: string): string => description.trim().split(/\n\s*\n/).at(-1) ?? description

type Props = {
  top: Context
  /** The lead is a decree in force itself: these are in force as well. */
  also: boolean
  lists: SanctionListLink[]
  decrees: RegisterEntry[]
  /** Pinned entries that aren't decrees in force. */
  kept: RegisterEntry[]
}

/** What stands, whatever the newest entry is: the sanction lists and the decrees in force, then the documents of state kept at hand. */
export function Standing({ top, also, lists, decrees, kept }: Props) {
  const shown = decrees.slice(0, MOST)
  return (
    <>
      {lists.length || shown.length ? (
        <section aria-labelledby="in-force" className="gz-standing">
          <h2 id="in-force">{also ? 'Also in force' : 'In force'}</h2>
          <ul>
            {lists.map((list) => (
              <li key={list.href}>
                <h3>
                  <Link className="gz-plain" href={list.href}>
                    {list.name}
                  </Link>
                </h3>
                <p>
                  <strong>{people(list.players)}</strong>, last changed{' '}
                  <time className="gz-date" dateTime={list.changedAt}>
                    {formatDate(list.changedAt)}
                  </time>
                  .
                </p>
                {list.description ? <p className="gz-about">{asks(list.description)}</p> : null}
              </li>
            ))}
            {shown.map((decree) => (
              <li key={decree.id}>
                <h3>
                  <Link className="gz-plain" href={articleHref(decree)}>
                    {decree.title}
                  </Link>
                </h3>
                <p>
                  Decree of <span className="gz-date">{formatDate(enteredAt(decree))}</span>.
                </p>
              </li>
            ))}
          </ul>
          {decrees.length > shown.length ? (
            <p>
              <Link className="gz-link gz-strong" href={archiveHref(top, 'decree')}>
                All decrees
              </Link>
            </p>
          ) : null}
        </section>
      ) : null}
      {kept.length ? (
        <section aria-labelledby="documents-of-state" className="gz-standing gz-kept">
          <h2 id="documents-of-state">Documents of state</h2>
          <ul>
            {kept.map((entry) => (
              <li key={entry.id}>
                <h3>
                  <Link className="gz-plain" href={articleHref(entry)}>
                    {entry.title}
                  </Link>
                </h3>
                <p>
                  {typeLabel(entry)} of <span className="gz-date">{formatDate(enteredAt(entry))}</span>.
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}
