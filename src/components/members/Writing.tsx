import Link from 'next/link'
import type { ReactNode } from 'react'

import type { Level } from '@/access/scope'
import { cn } from '@/blocks/components/shared'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { contextOf, formatDate, resolveByline, type ResolvedByline } from '@/components/site/format'
import type { Article, Profile, User } from '@/payload-types'

/**
 * The writer's part of the account page, shown only to those who write, or
 * once did: what they've written, where they may write, and the names
 * they're credited by.
 */

export type WritingGrant = { name: string; level: Level }

const GRANT_WORDS: Record<Level, string> = {
  write: 'Write drafts for',
  publish: 'Write and publish in',
  manage: 'Run',
}

const label = 'text-[11px] uppercase tracking-[0.2em] text-saffron-600'
const textLink = 'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900'

function StatusBadge({ published }: { published: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em]',
        published ? 'bg-sea-800 text-sand-50' : 'border border-saffron-500/50 text-saffron-600',
      )}
    >
      {published ? 'Published' : 'Draft'}
    </span>
  )
}

function WhereTheyWrite({ role, grants }: { role: User['role']; grants: WritingGrant[] }): ReactNode {
  if (role === 'admin' || role === 'editor') {
    return (
      <p className="mt-3 text-sm leading-relaxed text-ink-700">
        Everywhere. You can edit and publish anything
        {role === 'admin' ? ', and you look after everyone’s accounts.' : '.'}
      </p>
    )
  }
  if (grants.length === 0) {
    return (
      <p className="mt-3 text-sm leading-relaxed text-ink-500">
        Nowhere at the moment. What you’ve written is still yours; to write again, ask one of the site’s admins.
      </p>
    )
  }
  return (
    <>
      <ul className="mt-3 flex flex-col gap-1.5">
        {grants.map((grant) => (
          <li key={`${grant.name}-${grant.level}`} className="text-sm leading-relaxed text-ink-500">
            {GRANT_WORDS[grant.level]} <span className="font-semibold text-ink-900">{grant.name}</span>
          </li>
        ))}
      </ul>
      {grants.every((grant) => grant.level === 'write') ? (
        <p className="mt-3 text-xs leading-relaxed text-ink-500">An editor there reads your drafts and publishes them.</p>
      ) : null}
    </>
  )
}

type Props = {
  user: User
  /** Whether the Publishing Desk is open to them. */
  hasDesk: boolean
  /** Their name as the papers would print it without a byline profile. */
  self: Pick<ResolvedByline, 'name' | 'avatar'>
  grants: WritingGrant[]
  articles: Article[]
  /** Where readers find those that are published, by id. An article here whose latest version is a draft has changes that aren't up yet. */
  live: Map<number, string>
  /** Every article of theirs, of which `articles` are the latest. */
  count: number
  profiles: Profile[]
  contextName: (value: number | { id: number } | null | undefined) => string | undefined
}

export function Writing({ user, hasDesk, self, grants, articles, live, count, profiles, contextName }: Props) {
  return (
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div>
        {articles.length === 0 ? (
          <p className="border border-sand-300 bg-sand-100/50 px-6 py-10 text-center text-[15px] leading-relaxed text-ink-500">
            Nothing written yet. Your drafts and articles will be listed here.
          </p>
        ) : (
          <ul className="border-t border-sand-300">
            {articles.map((article) => {
              const href = live.get(article.id)
              return (
                <li key={article.id} className="flex items-start justify-between gap-5 border-b border-sand-300 py-3.5">
                  <div className="min-w-0">
                    <p className="font-display text-lg leading-snug text-sea-950 [overflow-wrap:anywhere]">
                      {href ? (
                        <Link className="decoration-sea-700/40 decoration-1 underline-offset-4 hover:underline" href={href} prefetch={false}>
                          {article.title}
                        </Link>
                      ) : (
                        article.title
                      )}
                    </p>
                    <p className="mt-0.5 text-[13px] text-ink-500">
                      {[
                        contextOf(article)?.label ?? contextOf(article)?.name,
                        formatDate(article.updatedAt),
                        href && article._status !== 'published' ? 'changes not yet published' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <span className="mt-1 shrink-0">
                    <StatusBadge published={Boolean(href)} />
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {count > articles.length ? (
          <p className="mt-4 text-sm text-ink-500">
            The latest {articles.length} of {count}.{hasDesk ? ' The rest are in the Publishing Desk.' : ''}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-6 md:max-lg:grid-cols-[repeat(2,minmax(0,1fr))]">
        <section aria-labelledby="where-you-write" className="border border-sand-300 p-6">
          <h3 className={label} id="where-you-write">
            Where you can write
          </h3>
          <WhereTheyWrite grants={grants} role={user.role} />
        </section>

        <section aria-labelledby="your-bylines" className="border border-sand-300 p-6">
          <h3 className={label} id="your-bylines">
            Your bylines
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-ink-500">The names printed above what you write.</p>
          <ul className="mt-3 divide-y divide-sand-300 border-t border-sand-300">
            {profiles.length === 0 ? (
              <li className="flex items-center gap-3 pt-3">
                <BylineAvatar byline={self} size={32} tone="gazette" />
                <p className="min-w-0 text-sm font-medium text-ink-900 [overflow-wrap:anywhere]">{self.name}</p>
              </li>
            ) : (
              profiles.map((profile) => {
                const byline = resolveByline({ author: user, byline: profile })
                if (!byline) return null
                const retired = profile.active === false
                return (
                  <li key={profile.id} className="flex items-center gap-3 py-3 last:pb-0">
                    <BylineAvatar byline={byline} size={32} tone="gazette" />
                    <p className="min-w-0 text-sm leading-snug text-ink-700 [overflow-wrap:anywhere]">
                      <span className={cn('font-medium', retired ? 'text-ink-500' : 'text-ink-900')}>{byline.name}</span>
                      {byline.title ? `, ${byline.title}` : null}
                      <span className="block text-xs text-ink-500">
                        {[...(profile.contexts ?? []).map(contextName), retired ? 'no longer used' : null].filter(Boolean).join(' · ')}
                      </span>
                    </p>
                  </li>
                )
              })
            )}
          </ul>
          {hasDesk ? (
            <p className="mt-4 text-xs text-ink-500">
              Change them in the desk, under{' '}
              <Link className={textLink} href="/admin/collections/profiles" prefetch={false}>
                Profiles
              </Link>
              .
            </p>
          ) : null}
        </section>
      </div>
    </div>
  )
}
