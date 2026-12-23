import type { Metadata } from 'next'
import Link from 'next/link'

import { Entrance } from '@/components/members/Entrance'
import { ResetFlow } from '@/components/members/ResetFlow'
import { WalkWarning } from '@/components/members/WalkNotes'
import { WALKS_ON } from '@/maps/walk'

export const metadata: Metadata = { title: 'Get back into your account', robots: { index: false } }

const link = 'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900'

const remembered = (
  <p className="text-sm text-ink-500">
    Remembered it?{' '}
    <Link className={link} href="/login">
      Sign in
    </Link>
  </p>
)

/**
 * A forgotten password or sign-in name. While walks are on, whoever walks as
 * the player opens the player's account (src/lib/walk.ts); while they're
 * off, an administrator does it (Users, in the Publishing Desk), and the
 * page only says so. Nothing here is about anyone, so the page is static.
 */
export default function ResetPage() {
  if (!WALKS_ON) {
    return (
      <Entrance eyebrow="Sign in" title="Get back into your account">
        <section aria-labelledby="ask-an-admin" className="mt-6 border border-sand-300 bg-sand-100/50 p-5 sm:p-7">
          <h2 className="font-display text-2xl leading-tight text-sea-950" id="ask-an-admin">
            Ask an administrator
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-700">
            There’s no way to do this by yourself at the moment. An administrator can set a new password for you, or tell you your sign-in name. Ask
            one in the game or on Discord.
          </p>
          <ul className="mt-4 list-disc space-y-2 ps-5 text-[15px] leading-relaxed text-ink-700 marker:text-saffron-600">
            <li>Asking in the game, as your player, shows them it’s you.</li>
            <li>Nobody needs your old password, so don’t send it to anyone.</li>
            <li>Once you’re back in, choose a password of your own on your page.</li>
          </ul>
        </section>
        <div className="mt-8">{remembered}</div>
      </Entrance>
    )
  }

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
        {remembered}
      </div>
    </Entrance>
  )
}
