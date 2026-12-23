import type { Metadata } from 'next'

import { Decide } from '@/components/members/confirm/Decide'
import { asCode, Find, NotAnAdmin, Says, text, textLink, Waiting, whoAsks } from '@/components/members/confirm/parts'
import { Entrance } from '@/components/members/Entrance'
import { BedrockMark } from '@/components/site/BedrockMark'
import { formatDate } from '@/components/site/format'
import { Link } from '@/components/site/Link'
import { claimants } from '@/lib/claims'
import { isBedrockName } from '@/maps/players'

// Its link is posted in public and fetched for a preview: no name and no code is in what's fetched.
export const metadata: Metadata = { title: 'Confirm a player', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

const warning = 'border-l-4 border-coral-600 bg-coral-600/5 px-4 py-3 text-sm leading-relaxed text-ink-700'
const term = 'text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500'

/** One account that waits, by the code its owner posted: who they say they are, and the question of whether that player posted it. */
export default async function ConfirmCodePage({ params }: { params: Promise<{ code: string }> }) {
  const code = asCode((await params).code)
  const { payload, user, admin } = await whoAsks(code ? `/confirm/${code}` : '/confirm')
  if (!admin) return <NotAnAdmin code={code} user={user} />

  const waiting = await claimants(payload)
  const one = code ? waiting.find((each) => each.code === code) : undefined

  if (!one) {
    return (
      <Entrance eyebrow="For admins" title="Nobody waits with this code">
        <p className={`mt-6 ${text}`}>
          {code ? <span className="font-mono font-semibold tracking-[0.08em]">{code}</span> : 'That'} isn’t a code anyone waits with now. They
          may have been confirmed already, or have given another name since, which changes the code. Check it against the message, or pick
          them from the list.
        </p>
        <div className="mt-6">
          <Find />
        </div>
        <div className="mt-8">
          <Waiting waiting={waiting} />
        </div>
      </Entrance>
    )
  }

  const others = waiting.filter((each) => each.code !== one.code)
  const { player } = one
  return (
    <Entrance eyebrow="For admins" title="Confirm a player">
      <section aria-labelledby="claimant" className="mt-6 border border-sand-300 bg-sand-50">
        <div className="flex items-center gap-4 px-5 py-5 sm:px-6">
          <Says one={one} size={64} />
          <h2 className="min-w-0 leading-tight" id="claimant">
            <span aria-hidden="true" className={`block ${term}`}>
              Says they are
            </span>
            <span className="mt-1 block font-display text-3xl text-sea-950 [overflow-wrap:anywhere]">
              {player}
              {isBedrockName(player) ? <BedrockMark /> : null}
            </span>
          </h2>
        </div>
        <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-4 border-t border-sand-300 px-5 py-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-6">
          <div>
            <dt className={term}>Code</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold leading-none tracking-[0.16em] text-sea-950">{one.code}</dd>
          </div>
          <div className="min-w-0">
            <dt className={term}>Signs in as</dt>
            <dd className="mt-1 text-[15px] text-ink-900 [overflow-wrap:anywhere]">{one.username}</dd>
          </div>
          <div>
            <dt className={term}>Waiting since</dt>
            <dd className="mt-1 text-[15px] text-ink-900">{formatDate(one.since)}</dd>
          </div>
        </dl>
        {one.taken || one.rivals > 0 ? (
          <div className="flex flex-col gap-3 px-5 pb-5 sm:px-6">
            {one.taken ? (
              <p className={warning}>
                <strong className="font-semibold text-ink-900">
                  <span className="[overflow-wrap:anywhere]">{player}</span> is on another account already,
                </strong>{' '}
                so this can’t be confirmed. If that other account is the mistake, take the name off it under{' '}
                <Link className={textLink} href="/admin/collections/users" prefetch={false}>
                  Users
                </Link>{' '}
                first; otherwise turn this down.
              </p>
            ) : null}
            {one.rivals > 0 ? (
              <p className={warning}>
                <strong className="font-semibold text-ink-900">
                  {one.rivals === 1 ? 'One other account says' : `${one.rivals} other accounts say`} it’s{' '}
                  <span className="[overflow-wrap:anywhere]">{player}</span> too.
                </strong>{' '}
                The name tells you nothing here: go by the code. Confirm only the one whose code the player posted.
              </p>
            ) : null}
          </div>
        ) : null}
        <Decide code={one.code} next={others[0] ? { code: others[0].code, left: others.length } : null} player={player} taken={one.taken} />
      </section>
      <p className="mt-6 text-sm text-ink-500">
        <Link className={textLink} href="/confirm" prefetch={false}>
          {others.length ? `Everyone who waits (${others.length} more)` : 'Back to the list'}
        </Link>
      </p>
    </Entrance>
  )
}
