import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { Find, NotAnAdmin, text, Waiting, whoAsks } from '@/components/members/confirm/parts'
import { Entrance } from '@/components/members/Entrance'
import { claimants, findClaimant } from '@/lib/claims'

// Its link is posted in public and fetched for a preview: nothing of who waits is in what's fetched.
export const metadata: Metadata = { title: 'Confirm players', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

/**
 * Everyone who made an account with an open invitation and waits for an
 * admin to confirm which player they are (src/lib/claims.ts), and a field
 * for the code one of them posted.
 */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams
  const said = (Array.isArray(q) ? q[0] : q)?.slice(0, 400).trim() ?? ''
  const { payload, user, admin } = await whoAsks('/confirm')
  if (!admin) return <NotAnAdmin user={user} />

  const waiting = await claimants(payload)
  const found = said ? findClaimant(waiting, said) : null
  if (found) redirect(`/confirm/${found.code}`)

  return (
    <Entrance eyebrow="For admins" title="Confirm players">
      <p className={`mt-6 ${text}`}>
        People who joined with an open invitation say which player they are, and post a code in the game or on Discord. When you’ve seen
        that player post it, confirm it here.
      </p>
      <div className="mt-6">
        <Find missed={Boolean(said)} said={said} />
      </div>
      <div className="mt-8">
        <Waiting waiting={waiting} />
      </div>
    </Entrance>
  )
}
