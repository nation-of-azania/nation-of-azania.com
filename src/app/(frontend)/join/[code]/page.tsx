import type { Metadata } from 'next'
import { headers as nextHeaders } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'

import { Entrance } from '@/components/members/Entrance'
import { InvitedPlayer } from '@/components/members/InvitedPlayer'
import { InviteForm } from '@/components/members/InviteForm'
import { JoinFlow } from '@/components/members/JoinFlow'
import { Kept, LinkWarning, WalkWarning } from '@/components/members/WalkNotes'
import { LinkButton } from '@/components/site/LinkButton'
import { openInvite } from '@/lib/invites'
import { WALKS_ON } from '@/maps/walk'

export const metadata: Metadata = {
  title: 'Make your account',
  robots: { index: false, follow: false },
  // The address is the invitation: it isn't handed to whatever they go to next.
  referrer: 'no-referrer',
}
export const dynamic = 'force-dynamic'

const text = 'text-[15px] leading-relaxed text-ink-700'

/**
 * An invitation opened (Administration → Invitations), by a player of any
 * nation. One that names its player makes that player's account with no
 * more asked (src/lib/invites.ts); one that names nobody asks which player
 * they are, by a walk in the game while walks are on (src/lib/walk.ts) and
 * by their word, for an admin to add, while they're off.
 */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await nextHeaders() }).catch(() => ({ user: null }))
  const invite = await openInvite(payload, code)

  if (user) {
    return (
      <Entrance eyebrow="By invitation" title="You’re already in">
        <p className={`mt-6 ${text}`}>
          You’re signed in as <span className="font-semibold [overflow-wrap:anywhere]">{user.name ?? user.username}</span>, so there’s no need for a
          new account.{' '}
          {invite && !invite.player ? 'This invitation hasn’t been used: if it was meant for a friend, it still works for them.' : null}
          {invite?.player ? (
            <>
              This invitation is for <span className="font-semibold [overflow-wrap:anywhere]">{invite.player}</span> and hasn’t been used.
            </>
          ) : null}
        </p>
        <p className={`mt-3 ${text}`}>
          {invite?.player
            ? `If that’s your other player, ${WALKS_ON ? 'add the name to this account from your page' : 'ask an admin to add the name to this account'}. If it isn’t you, tell whoever sent the link.`
            : `Playing on Java and Bedrock? Both can go on the one account${WALKS_ON ? ', from your page.' : ': ask an admin to add the other name.'}`}
        </p>
        <LinkButton className="mt-6" href="/account" prefetch={false} variant="primary">
          Go to your page
        </LinkButton>
      </Entrance>
    )
  }

  if (!invite) {
    return (
      <Entrance eyebrow="By invitation" title="This invitation is closed">
        <p className={`mt-6 ${text}`}>
          It’s been used, or it’s run out. Check that you have the whole link, or ask whoever sent it for a new one.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <LinkButton href="/login" prefetch={false} variant="primary">
            I have an account
          </LinkButton>
          <LinkButton href="/maps" prefetch={false} variant="outline">
            Look at the map
          </LinkButton>
        </div>
      </Entrance>
    )
  }

  const { player } = invite
  const walks = !player && WALKS_ON

  return (
    <Entrance eyebrow="You’re invited" title="Make your account">
      {player ? (
        <div className="mt-6">
          <InvitedPlayer player={player} />
        </div>
      ) : null}
      <p className={`mt-5 ${text}`}>
        For players of Rulercraft, from Azania or any other nation. With an account you can put places, roads and events on Azeegle Maps in the
        town you live in.
      </p>
      <div className="mt-6">{walks ? <JoinFlow code={code} /> : <InviteForm code={code} named={Boolean(player)} />}</div>
      <div className="mt-10 space-y-6">
        {walks ? <WalkWarning /> : player ? <LinkWarning player={player} /> : null}
        <Kept>
          Your player’s name, your sign-in name, your password (scrambled, so nobody can read it) and what you add to the map. No email. We never ask
          who you are outside the game, so please don’t tell us.
        </Kept>
      </div>
    </Entrance>
  )
}
