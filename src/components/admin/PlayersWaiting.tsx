import Link from 'next/link'
import type { ServerProps } from 'payload'

import { hasRole } from '@/access'
import type { User } from '@/payload-types'

/**
 * For admins, before the dashboard and the list of invitations: how many
 * accounts from an open link wait to be confirmed (src/lib/claims.ts), with
 * the way to the page where it's done. Nothing when nobody waits.
 */
export async function PlayersWaiting({ payload, user }: ServerProps) {
  if (!user || !hasRole(user as User, 'admin')) return null
  const waiting = await payload
    .count({ collection: 'users', where: { claimCode: { exists: true } }, overrideAccess: false, user })
    .then(({ totalDocs }) => totalDocs)
    .catch(() => 0)
  if (!waiting) return null
  return (
    <section aria-label="Players to confirm" className="press-waiting">
      <p style={{ margin: 0 }}>
        {waiting === 1 ? 'One new account waits' : `${waiting} new accounts wait`} for you to confirm who they are.{' '}
        <Link href="/confirm" prefetch={false}>
          Confirm players
        </Link>
      </p>
    </section>
  )
}
