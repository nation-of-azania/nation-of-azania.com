import { headers as nextHeaders } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { Entrance } from '@/components/members/Entrance'
import { BedrockMark } from '@/components/site/BedrockMark'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { formatDate, playerAvatar } from '@/components/site/format'
import { LinkButton } from '@/components/site/LinkButton'
import { claimOf, type Claimant } from '@/lib/claims'
import { signedIn } from '@/lib/signedIn'
import { isBedrockName } from '@/maps/players'

/**
 * The pages where an admin confirms who posted a code (src/lib/claims.ts),
 * reached from a message on Discord, often on a phone: /confirm, with
 * everyone who waits, and /confirm/CODE, with one of them.
 */

export const text = 'text-[15px] leading-relaxed text-ink-700'
export const textLink =
  'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] transition-colors hover:text-sea-900 hover:decoration-sea-900'

// As the forms' own (FormControls.tsx), which a page on the server can't borrow from the browser's file.
const fieldClass =
  'w-full border border-sand-300 bg-sand-50 px-3.5 py-2.5 text-ink-900 transition-colors placeholder:text-ink-400 focus:border-sea-700 aria-invalid:border-coral-600'
const labelClass = 'text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500'

/** A code as it's kept, from however it was typed; '' for what can't be one. */
export const asCode = (raw: string) => (/^[a-z0-9]{1,10}$/i.test(raw) ? raw.toUpperCase() : '')

/** Whoever is signed in, sent to sign in first if nobody is, and back to `path` after. */
export async function whoAsks(path: string) {
  const payload = await getPayload({ config })
  const user = await signedIn(payload, await nextHeaders())
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  return { payload, user, admin: user.role === 'admin' }
}

/** For someone signed in who isn't an admin. It says what they wait with only when the code is their own, and nothing of anyone else. */
export function NotAnAdmin({ user, code }: { user: Parameters<typeof claimOf>[0]; code?: string }) {
  const own = claimOf(user)
  const theirs = Boolean(own && code && own.code === code)
  return (
    <Entrance eyebrow="For admins" title={theirs ? 'This is your own code' : 'This page is for Azania’s admins'}>
      {theirs && own ? (
        <p className={`mt-6 ${text}`}>
          An admin opens this link to confirm that you’re <span className="font-semibold [overflow-wrap:anywhere]">{own.player}</span>. There’s
          nothing for you to do here: once they have, your player shows on your page.
        </p>
      ) : (
        <p className={`mt-6 ${text}`}>
          It’s where they confirm which player a new account belongs to, so there’s nothing here for you.
          {own ? ' If you’re waiting to be confirmed yourself, your code and what to do with it are on your page.' : null}
        </p>
      )}
      <LinkButton className="mt-6" href="/account" prefetch={false} variant="primary">
        Go to your page
      </LinkButton>
    </Entrance>
  )
}

/** A code typed, or the whole message it came in: the page finds whose it is (src/lib/claims.ts → findClaimant). */
export function Find({ said, missed = false }: { said?: string; missed?: boolean }) {
  return (
    <form action="/confirm" className="flex flex-col gap-1.5" method="get" role="search">
      <label className={labelClass} htmlFor="find-code">
        Find a code
      </label>
      <p className="text-xs leading-relaxed text-ink-500" id="find-code-hint">
        Type the code, or paste the whole message it came in.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          aria-describedby={missed ? 'find-code-error find-code-hint' : 'find-code-hint'}
          aria-invalid={missed || undefined}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          autoFocus={missed}
          className={`${fieldClass} min-h-11 min-w-0 flex-1 basis-48`}
          defaultValue={said}
          id="find-code"
          maxLength={400}
          name="q"
          required
          spellCheck={false}
        />
        <button className="inline-flex min-h-11 items-center justify-center bg-sea-800 px-5 text-sm font-semibold tracking-wide text-sand-50 transition-colors hover:bg-sea-700" type="submit">
          Find
        </button>
      </div>
      {missed ? (
        <p className="text-sm font-medium leading-relaxed text-coral-700" id="find-code-error" role="alert">
          Nobody waits with that. They may be confirmed already, or have given another name since, which changes the code.
        </p>
      ) : null}
    </form>
  )
}

/** A claimant's head (a Java player's) or initial, and the name they say is theirs. */
export function Says({ one, size }: { one: Pick<Claimant, 'player'>; size: 40 | 64 }) {
  return (
    <>
      <BylineAvatar byline={{ name: one.player, avatar: playerAvatar(one.player) }} size={size} tone="gazette" />
      <span className="sr-only">Says they are </span>
    </>
  )
}

const since = (one: Claimant) => formatDate(one.since)

/** Everyone who waits, whoever has waited longest first; each opens its card. */
export function Waiting({ waiting, heading = 'Waiting to be confirmed' }: { waiting: Claimant[]; heading?: string }) {
  if (!waiting.length) {
    return (
      <section aria-labelledby="waiting-heading" className="border border-sand-300 bg-sand-100/50 px-5 py-6 sm:px-6">
        <h2 className="font-display text-2xl leading-tight text-sea-950" id="waiting-heading">
          Nobody is waiting
        </h2>
        <p className={`mt-2 ${text}`}>
          Everyone who’s said which player they are has been confirmed.
        </p>
        <p className={`mt-4 ${text}`}>
          <strong className="font-semibold text-ink-900">To invite people without naming each one,</strong> make an open link: in the Publishing
          Desk, under Administration → Invitations → Create New, leave the Minecraft name empty and say how many may use it. Post the link
          anywhere. Whoever joins gets a code to post as their player, and you confirm it here.
        </p>
        <LinkButton className="mt-5" href="/admin/collections/invites/create" prefetch={false} variant="outline">
          Make an open invitation
        </LinkButton>
      </section>
    )
  }
  return (
    <section aria-labelledby="waiting-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-2xl leading-tight text-sea-950" id="waiting-heading">
          {heading}
        </h2>
        <p className="text-sm text-ink-500">{waiting.length === 1 ? 'One account' : `${waiting.length} accounts`}, longest wait first</p>
      </div>
      <ul className="mt-4 flex flex-col gap-2">
        {waiting.map((one) => (
          <li key={one.code}>
            <Link
              className="flex min-h-16 items-center gap-3.5 border border-sand-300 bg-sand-50 px-4 py-3 transition-colors hover:border-sea-700 hover:bg-sea-100/40"
              href={`/confirm/${one.code}`}
              prefetch={false}
            >
              <Says one={one} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink-900 [overflow-wrap:anywhere]">
                  {one.player}
                  {isBedrockName(one.player) ? <BedrockMark /> : null}
                </span>
                <span className="block text-[13px] leading-snug text-ink-500">
                  Since {since(one)}
                  {one.taken ? ' · already on another account' : one.rivals ? ` · ${one.rivals === 1 ? 'one other says' : `${one.rivals} others say`} the same` : ''}
                </span>
              </span>
              <span className="shrink-0 font-mono text-lg font-semibold tracking-[0.12em] text-sea-950">
                <span className="sr-only">code </span>
                {one.code}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
