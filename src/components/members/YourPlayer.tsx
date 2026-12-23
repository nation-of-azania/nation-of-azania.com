'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'

import { sayWhoIAm } from '@/app/(frontend)/account/actions'
import { cn } from '@/blocks/components/shared'
import { BedrockMark } from '@/components/site/BedrockMark'
import type { Claim } from '@/lib/claims'
import { isBedrockName } from '@/maps/players'

import { CheckMark, Field, SubmitButton } from './FormControls'

/**
 * The account page of someone with no player yet, while walks are off
 * (src/maps/walk.ts): who they say they are and the code to post for an
 * admin to confirm it (src/lib/claims.ts), or, when they've said nothing,
 * the question. It's the one place this is told: the map's rights beside it
 * and Settings below only point here.
 */

const noop = () => () => {}
/** The site's address, once the browser knows it; the server's markup has the path alone. */
const useOrigin = () =>
  useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => '',
  )

const quiet =
  'inline-flex min-h-11 items-center justify-center border border-sea-700/40 px-4 text-sm font-semibold text-sea-800 transition-colors hover:border-sea-700 hover:bg-sea-100/60'
const textButton =
  'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] transition-colors hover:text-sea-900 hover:decoration-sea-900'

/** Kept in this browser while they wait, so the page can say so once the player is on the account (Confirmed, below). */
const KEY = 'azania:waiting-as'
const remember = (player: string | null) => {
  try {
    if (player) localStorage.setItem(KEY, player)
    else localStorage.removeItem(KEY)
  } catch {
    // A browser that keeps nothing: they see their player all the same.
  }
}

/** What goes on Discord: who they are, the code, and the page an admin confirms it on. */
const discordMessage = ({ player, code }: Claim, origin: string) =>
  `I’m ${player} on Rulercraft. My code for my Azania account is ${code}. Admins: ${origin}/confirm/${code}`

function NameForm({ was, onSaid, onCancel }: { was?: string; onSaid: (player: string) => void; onCancel?: () => void }) {
  const [name, setName] = useState(was ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>('input')?.focus()
  }, [error])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    if (!name.trim()) return setError('Enter your name in the game.')
    setPending(true)
    setError(null)
    try {
      const answer = await sayWhoIAm(name)
      if (answer.ok) return onSaid(answer.player)
      setError(answer.message)
    } catch {
      setError('We couldn’t reach the site. Check your connection and try again.')
    }
    setPending(false)
  }

  return (
    <form aria-busy={pending || undefined} className="flex max-w-md flex-col gap-4" noValidate onSubmit={submit} ref={form}>
      <Field
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        error={error ?? undefined}
        hint="As it’s spelt in the game. If you play on Bedrock (phone, tablet or console), put the dot in front."
        label="Your name in the game"
        maxLength={17}
        name="player"
        onChange={(event) => {
          setName(event.target.value)
          setError(null)
        }}
        required
        spellCheck={false}
        value={name}
      />
      {/* The field says what's wrong to someone who lands on it; this says it aloud the moment it happens. */}
      <p className="sr-only" role="alert">
        {error ?? ''}
      </p>
      <div className="flex flex-wrap gap-3">
        <SubmitButton className="min-h-11" pending={pending} pendingLabel="Saving…">
          {was ? 'Change the name' : 'Get my code'}
        </SubmitButton>
        {onCancel ? (
          <button className={quiet} onClick={onCancel} type="button">
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  )
}

function Way({ title, best = false, children }: { title: string; best?: boolean; children: ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col items-start border border-sand-300 bg-sand-100/50 p-4">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] font-semibold text-ink-900">
        {title}
        {best ? <span className="bg-saffron-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-700">Best</span> : null}
      </p>
      {children}
    </li>
  )
}

export function YourPlayer({ claim, className }: { claim: Claim | null; className?: string }) {
  const router = useRouter()
  const [changing, setChanging] = useState(false)
  /** What was last done, said aloud and shown: a copy, a new code. */
  const [said, setSaid] = useState<{ words: string; n: number } | null>(null)
  const [checking, setChecking] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const origin = useOrigin()
  const say = (words: string) => setSaid((before) => ({ words, n: (before?.n ?? 0) + 1 }))

  useEffect(() => remember(claim?.player ?? null), [claim?.player])
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = (text: string, done: string) =>
    void navigator.clipboard.writeText(text).then(
      () => say(done),
      () => say('Couldn’t copy it. Select the text and copy it by hand.'),
    )

  const onSaid = (player: string) => {
    setChanging(false)
    say(claim && claim.player !== player ? `You now say you’re ${player}. This is your new code; the old one no longer works.` : '')
    router.refresh()
    requestAnimationFrame(() => heading.current?.focus())
  }

  const box = cn('min-w-0 scroll-mt-6 border border-sand-300 bg-sand-50', className)

  if (!claim) {
    return (
      <section aria-labelledby="your-players-heading" className={cn(box, 'px-5 py-6 sm:px-6')} id="your-players">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-saffron-600">No player on your account yet</p>
        <h3 className="mt-1.5 font-display text-2xl leading-tight text-sea-950 outline-none" id="your-players-heading" ref={heading} tabIndex={-1}>
          Which player are you?
        </h3>
        <p className="mb-5 mt-2 max-w-lg text-sm leading-relaxed text-ink-700">
          Tell us your name in the game and you get a short code to post, so an admin can see it’s really you. After that your town and
          nation appear here, whichever nation that is, and you can draw in your town. Until then you can look around the map.
        </p>
        <NameForm onSaid={onSaid} />
        <p className="mt-5 max-w-lg text-sm leading-relaxed text-ink-500">
          Had a code before, and it’s gone? An admin couldn’t tell it was you. Say your name again and post the new code as that player.
        </p>
      </section>
    )
  }

  const { player, code } = claim
  return (
    <section aria-labelledby="your-players-heading" className={box} id="your-players">
      <div className="border-b border-sand-300 px-5 py-6 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-saffron-600">One step left</p>
        <h3 className="mt-1.5 font-display text-2xl leading-tight text-sea-950 outline-none [overflow-wrap:anywhere]" id="your-players-heading" ref={heading} tabIndex={-1}>
          You say you’re {player}
          {isBedrockName(player) ? <BedrockMark /> : null}
        </h3>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-700">
          Anyone could type that name, so an admin checks it’s you. Post this code where one will see it, and your player goes on your
          account.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 border-l-4 border-saffron-500 bg-saffron-100 px-4 py-4 sm:px-5">
          <p className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-700">Your code</span>
            <span className="mt-0.5 block select-all font-mono text-4xl font-semibold leading-none tracking-[0.2em] text-sea-950 sm:text-5xl" data-claim-code>
              {code}
            </span>
          </p>
          <button className={cn(quiet, 'bg-sand-50')} onClick={() => copy(code, 'Code copied.')} type="button">
            Copy the code
          </button>
        </div>
        <div aria-atomic="true" role="status">
          {said?.words ? (
            <p className="mt-3 flex items-start gap-2 text-sm font-semibold text-sea-800" key={said.n}>
              <CheckMark className="mt-[3px] size-3.5 shrink-0" />
              <span>{said.words}</span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="px-5 py-6 sm:px-6">
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">Where to post it</h4>
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          <Way best title="In the game">
            <p className="mt-1.5 text-sm leading-relaxed text-ink-700">
              Type the code in chat while you play as <span className="[overflow-wrap:anywhere]">{player}</span>. The chat shows your name, so
              that’s all an admin needs.
            </p>
          </Way>
          <Way title="On Discord">
            <p className="mt-1.5 text-sm leading-relaxed text-ink-700">
              Post it from the Discord account people know you by, where Azania’s admins read. This message says it all:
            </p>
            <p className="mt-2 w-full select-all border border-sand-300 bg-sand-50 px-3 py-2 text-[13px] leading-relaxed text-ink-700 [overflow-wrap:anywhere]">
              {discordMessage(claim, origin)}
            </p>
            <button
              className={cn(quiet, 'mt-3 w-full bg-sand-50 sm:w-auto')}
              onClick={() => copy(discordMessage(claim, window.location.origin), 'Message copied. Paste it on Discord.')}
              type="button"
            >
              Copy the message
            </button>
          </Way>
        </ul>

        <ul className="mt-5 flex max-w-2xl flex-col gap-2 text-sm leading-relaxed text-ink-700">
          <li>
            <strong className="font-semibold text-ink-900">The code is safe to post.</strong> It opens nothing. Your sign-in name and password
            aren’t: never post those, and never post a code someone else gave you.
          </li>
          <li>
            <strong className="font-semibold text-ink-900">Then come back here.</strong> There’s no email, so this page is where you’ll see
            it’s done. Meanwhile you can look around the map.{' '}
            <button
              aria-disabled={checking || undefined}
              className={textButton}
              onClick={() => {
                if (checking) return
                setChecking(true)
                router.refresh()
                // Long enough for the page to answer: if they're still waiting, say so.
                timer.current = setTimeout(() => {
                  setChecking(false)
                  say('Not confirmed yet. Admins aren’t always around: give it a while.')
                }, 1500)
              }}
              type="button"
            >
              {checking ? 'Checking…' : 'Check now'}
            </button>
          </li>
        </ul>

        <div className="mt-5 border-t border-sand-300 pt-4">
          {changing ? (
            <>
              <p className="mb-4 max-w-lg text-sm leading-relaxed text-ink-700">
                A new name gets a new code, and <span className="font-mono font-semibold">{code}</span> stops working. If you’ve posted it
                already, post the new one.
              </p>
              <NameForm onCancel={() => setChanging(false)} onSaid={onSaid} was={player} />
            </>
          ) : (
            <p className="text-sm leading-relaxed text-ink-500">
              Not the right name, or spelt wrong?{' '}
              <button
                className={textButton}
                onClick={() => {
                  setSaid(null)
                  setChanging(true)
                }}
                type="button"
              >
                Change it
              </button>
              . You’ll get a new code.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

let waitedAs: string | null | undefined
const readWaited = () => {
  if (waitedAs === undefined) {
    try {
      waitedAs = localStorage.getItem(KEY)
      localStorage.removeItem(KEY)
    } catch {
      waitedAs = null
    }
  }
  return waitedAs
}

/** For someone who waited in this browser and now has their player: the news, once. */
export function Confirmed({ names }: { names: string[] }) {
  const waited = useSyncExternalStore(noop, readWaited, () => null)
  const player = names.find((name) => name.toLowerCase() === waited?.toLowerCase())
  return (
    <div role="status">
      {player ? (
        <p className="mb-6 flex items-start gap-2 border border-sea-700/30 bg-sea-100/50 px-3.5 py-2.5 text-sm text-sea-800">
          <CheckMark className="mt-[3px] size-3.5 shrink-0" />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            An admin has confirmed you: {player} is on your account.
          </span>
        </p>
      ) : null}
    </div>
  )
}
