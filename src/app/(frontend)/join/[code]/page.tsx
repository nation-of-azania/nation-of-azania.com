import type { Metadata } from 'next'
import { headers as nextHeaders } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'

import { Entrance } from '@/components/members/Entrance'
import { JoinFlow } from '@/components/members/JoinFlow'
import { Kept, WalkWarning } from '@/components/members/WalkNotes'
import { LinkButton } from '@/components/site/LinkButton'
import { openInvite } from '@/lib/walk'

export const metadata: Metadata = {
  title: 'Make your account',
  robots: { index: false, follow: false },
  // The address is the invitation: it isn't handed to whatever they go to next.
  referrer: 'no-referrer',
}
export const dynamic = 'force-dynamic'

/** An invitation opened (Administration → Invitations): for a player of any nation, who proves who they are by walking (src/lib/walk.ts). */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await nextHeaders() }).catch(() => ({ user: null }))

  if (user) {
    return (
      <Entrance eyebrow="By invitation" title="You’re already in">
        <p className="mt-6 text-[15px] leading-relaxed text-ink-700">
          You’re signed in as <span className="font-semibold [overflow-wrap:anywhere]">{user.name ?? user.username}</span>, so there’s no need for a
          new account. This invitation hasn’t been used: if it was meant for a friend, send it on to them.
        </p>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-700">Playing on Java and Bedrock? Both can go on the one account, from your page.</p>
        <LinkButton className="mt-6" href="/account" prefetch={false} variant="primary">
          Go to your page
        </LinkButton>
      </Entrance>
    )
  }

  if (!(await openInvite(payload, code))) {
    return (
      <Entrance eyebrow="By invitation" title="This invitation is closed">
        <p className="mt-6 text-[15px] leading-relaxed text-ink-700">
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

  return (
    <Entrance eyebrow="You’re invited" title="Make your account">
      <p className="mt-5 text-[15px] leading-relaxed text-ink-700">
        For players of Rulercraft, from any nation. With an account you can put places, roads and events on Azeegle Maps in the town you live in.
      </p>
      <div className="mt-6">
        <JoinFlow code={code} />
      </div>
      <div className="mt-10 space-y-6">
        <WalkWarning />
        <Kept>
          Your player’s name, your sign-in name, your password (scrambled, so nobody can read it) and what you add to the map. No email. We never ask
          who you are outside the game, so please don’t tell us.
        </Kept>
      </div>
    </Entrance>
  )
}
