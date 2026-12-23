import Link from 'next/link'
import type { ServerProps } from 'payload'

import { hasRole } from '@/access'
import type { User } from '@/payload-types'
import { hostOf } from '@/press/licence'

/**
 * Before the dashboard (payload.config.ts → beforeDashboard): for editors
 * and admins, the applications for a press licence and the articles and
 * links of foreign firms that are waiting for them, each a link to where
 * it is answered. Nothing when nothing waits. For someone who writes under a
 * licence, one line to the page where their answers are. Nothing for
 * anyone else. Three small reads, as the person looking.
 */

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
          You write under a press licence. Where each article or link stands, and every note sent
          back, is on{' '}
          <Link href="/account/press" prefetch={false}>
            your press page
          </Link>
          .
        </p>
      </section>
    )
  }

  const waiting = await Promise.all([
    payload.find({
      collection: 'press-licences',
      where: { state: { equals: 'applied' } },
      sort: 'createdAt',
      select: { name: true, home: true, createdAt: true },
      limit: 20,
      ...as,
    }),
    payload.find({
      collection: 'press-submissions',
      where: { state: { equals: 'submitted' } },
      sort: 'createdAt',
      select: { title: true, article: true, firm: true, createdAt: true },
      limit: 20,
      ...as,
      depth: 1,
    }),
    payload.find({
      collection: 'news-links',
      where: { state: { equals: 'submitted' } },
      sort: 'createdAt',
      select: { title: true, url: true, firm: true, createdAt: true },
      limit: 20,
      ...as,
      depth: 1,
    }),
  ]).catch(() => null)
  if (!waiting) return null
  const [{ docs: applications }, { docs: articles }, { docs: links }] = waiting
  if (applications.length === 0 && articles.length === 0 && links.length === 0) return null
  return (
    <section aria-labelledby="press-waiting-title" className="press-waiting">
      <h2 className="press-waiting__title" id="press-waiting-title">
        Foreign press: waiting for you
      </h2>
      <div className="press-waiting__lists">
        {articles.length > 0 ? (
          <div>
            <h3 className="press-waiting__subtitle">Articles to read ({articles.length})</h3>
            <ul className="press-waiting__list">
              {articles.map((entry) => {
                const article = idOf(entry.article)
                const firm = entry.firm && typeof entry.firm === 'object' ? entry.firm.name : null
                return (
                  <li key={entry.id}>
                    <Link
                      href={
                        article != null
                          ? `/admin/collections/articles/${article}`
                          : `/admin/collections/press-submissions/${entry.id}`
                      }
                      prefetch={false}
                    >
                      {entry.title || 'Untitled'}
                    </Link>
                    <span className="press-waiting__meta">
                      {[firm, `handed in ${day(entry.createdAt)}`].filter(Boolean).join(' · ')}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
        {links.length > 0 ? (
          <div>
            <h3 className="press-waiting__subtitle">Links to look at ({links.length})</h3>
            <ul className="press-waiting__list">
              {links.map((link) => {
                const firm = link.firm && typeof link.firm === 'object' ? link.firm.name : null
                return (
                  <li key={link.id}>
                    <Link href={`/admin/collections/news-links/${link.id}`} prefetch={false}>
                      {link.title || 'Untitled'}
                    </Link>
                    <span className="press-waiting__meta">
                      {[firm, hostOf(link.url), `handed in ${day(link.createdAt)}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
        {applications.length > 0 ? (
          <div>
            <h3 className="press-waiting__subtitle">
              Applications for a licence ({applications.length})
            </h3>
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
      </div>
    </section>
  )
}
