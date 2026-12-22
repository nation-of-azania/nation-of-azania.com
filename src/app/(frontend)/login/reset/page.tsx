import type { Metadata } from 'next'
import Link from 'next/link'

import { Entrance } from '@/components/members/Entrance'
import { ResetFlow } from '@/components/members/ResetFlow'
import { WalkWarning } from '@/components/members/WalkNotes'

export const metadata: Metadata = { title: 'Get back into your account', robots: { index: false } }

/** A forgotten password or sign-in name: whoever walks as the player opens the player's account (src/lib/walk.ts). Nothing here is about anyone, so the page is static. */
export default function ResetPage() {
  return (
    <Entrance eyebrow="Sign in" title="Get back into your account">
      <div className="mt-6">
        <ResetFlow />
      </div>
      <div className="mt-10 space-y-6">
        <WalkWarning />
        <p className="text-sm leading-relaxed text-ink-500">
          Accounts that run the site (admins, editors, diplomats and the like) can’t be opened this way: an admin resets those. The same goes for an
          account with no player name on it.
        </p>
        <p className="text-sm text-ink-500">
          Remembered it?{' '}
          <Link className="font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900" href="/login">
            Sign in
          </Link>
        </p>
      </div>
    </Entrance>
  )
}
