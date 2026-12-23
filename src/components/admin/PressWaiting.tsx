import Link from 'next/link'
import type { ServerProps } from 'payload'

import { hasRole } from '@/access'
import type { User } from '@/payload-types'
import { hostOf } from '@/press/licence'

/**
 * Before the dashboard (payload.config.ts → beforeDashboard): for editors
 * and admins, the applications for a press licence that wait for a
 * decision, and what foreign firms published in the last week, articles and
 * links, each a link to where it can be looked at and taken down. Nobody
 * reads those first, so this is where staff glance afterwards. Nothing when
 * there's neither. For someone who writes under a licence, one line to the
 * page where they publish. Nothing for anyone else. Three small reads, as
 * the person looking.
 */

/** How far back what firms published is listed, and how much of it. */
const WEEK_MS = 7 * 86_400_000
const MOST = 20
const weekAgo = (): string => new Date(Date.now() - WEEK_MS).toISOString()

const idOf = (value: unknown): number | undefined =>
  typeof value === 'number' ? value : (value as { id?: number } | null | undefined)?.id

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const day = (value: string) => dateFormatter.format(new Date(value))

export async function PressWaiting({ payload, user }: ServerProps) {
  if (!user) return null
  const as = { overrideAccess: false, user, depth: 0, pagination: false } as const

  if (!hasRole(user as User, 'editor', 'admin')) {
    const writes = await payload
      .find({
        collection: 'press-licences',
        where: { or: [{ holder: { equals: user.id } }, { writers: { in: [user.id] } }] },
        select: { name: true },
        limit: 1,
        ...as,
      })
      .then(({ docs }) => docs.length > 0)
      .catch(() => false)
    if (!writes) return null
    return (
      <section aria-label="Press licence" className="press-waiting press-waiting--writer">
        <p>
          You write under a press licence. You publish from the article itself, or from{' '}
          <Link href="/account/press" prefetch={false}>
            your press page
          </Link>
          , where every note from the Government is too.
        </p>
      </section>
    )
  }

  const since = weekAgo()
  const read = await Promise.all([
    payload.find({
      collection: 'press-licences',
      where: { state: { equals: 'applied' } },
      sort: 'createdAt',
      select: { name: true, home: true, createdAt: true },
      limit: MOST,
      ...as,
    }),
    payload.find({
      collection: 'press-submissions',
      where: { createdAt: { greater_than: since } },
      sort: '-createdAt',
      select: { title: true, article: true, firm: true, state: true, createdAt: true },
      limit: MOST,
      ...as,
      depth: 1,
    }),
    payload.find({
      collection: 'news-links',
      where: { createdAt: { greater_than: since } },
      sort: '-createdAt',
      select: { title: true, url: true, firm: true, state: true, createdAt: true },
      limit: MOST,
      ...as,
      depth: 1,
    }),
  ]).catch(() => null)
  if (!read) return null
  const [{ docs: applications }, { docs: published }, { docs: links }] = read
  // An article published, changed and published again is one line: its latest.
  const seen = new Set<number>()
  const articles = published.filter((entry) => {
    const article = idOf(entry.article) ?? -entry.id
    return seen.has(article) ? false : Boolean(seen.add(article))
  })
  if (applications.length === 0 && articles.length === 0 && links.length === 0) return null
  const firmOf = (firm: unknown) => (firm && typeof firm === 'object' ? ((firm as { name?: string }).name ?? null) : null)
  const most = (n: number) => (n >= MOST ? `the latest ${MOST}` : String(n))
  return (
    <section aria-labelledby="press-waiting-title" className={`press-waiting${applications.length ? '' : ' press-waiting--quiet'}`}>
      <h2 className="press-waiting__title" id="press-waiting-title">
        Foreign press
      </h2>
      <p className="press-waiting__lead">
        A licence is the one thing you decide. After it, firms publish themselves and nobody reads it first: what went up this week is here, to glance at and take down if need
        be.
      </p>
      <div className="press-waiting__lists">
        {applications.length > 0 ? (
          <div>
            <h3 className="press-waiting__subtitle">Applications to decide ({applications.length})</h3>
            <ul className="press-waiting__list">
              {applications.map((licence) => (
                <li key={licence.id}>
                  <Link href={`/admin/collections/press-licences/${licence.id}`} prefetch={false}>
                    {licence.name}
                  </Link>
                  <span className="press-waiting__meta">
                    {licence.home} · applied {day(licence.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {articles.length > 0 ? (
          <div>
            <h3 className="press-waiting__subtitle">Articles published this week ({most(articles.length)})</h3>
            <ul className="press-waiting__list">
              {articles.map((entry) => {
                const article = idOf(entry.article)
                return (
                  <li key={entry.id}>
                    <Link href={article != null ? `/admin/collections/articles/${article}` : `/admin/collections/press-submissions/${entry.id}`} prefetch={false}>
                      {entry.title || 'Untitled'}
                    </Link>
                    <span className="press-waiting__meta">
                      {[firmOf(entry.firm), day(entry.createdAt), entry.state === 'returned' ? 'taken down by the Government' : entry.state === 'withdrawn' ? 'taken down by its writer' : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
        {links.length > 0 ? (
          <div>
            <h3 className="press-waiting__subtitle">Links put up this week ({most(links.length)})</h3>
            <ul className="press-waiting__list">
              {links.map((link) => (
                <li key={link.id}>
                  <Link href={`/admin/collections/news-links/${link.id}`} prefetch={false}>
                    {link.title || 'Untitled'}
                  </Link>
                  <span className="press-waiting__meta">
                    {[firmOf(link.firm), hostOf(link.url), day(link.createdAt), link.state === 'removed' ? 'taken down by the Government' : link.state === 'withdrawn' ? 'taken down by the firm' : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  )
}
