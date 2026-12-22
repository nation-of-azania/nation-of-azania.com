'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { linkPlayer } from '@/app/(frontend)/join/actions'
import { cn } from '@/blocks/components/shared'
import { useHydrated } from '@/components/maps/hooks'
import type { Walk as WalkState } from '@/maps/walk'

import { SubmitButton } from './FormControls'
import type { Edition } from './walk/PickPlayer'
import { forgetWalk, Walk, walkUnderWay } from './walk/Walk'

/**
 * The players on an account, one on Java and one on Bedrock, each added or
 * changed by walking as that player (src/lib/walk.ts). One walk at a time.
 */

const KINDS: { edition: Edition; label: string; plays: string }[] = [
  { edition: 'java', label: 'Java', plays: 'on a computer' },
  { edition: 'bedrock', label: 'Bedrock', plays: 'on a phone, tablet or console' },
]

type Names = Record<Edition, string | null>

export function PlayerNames({ names }: { names: Names }) {
  const [open, setOpen] = useState<Edition | null | undefined>(undefined)
  const [added, setAdded] = useState<string | null>(null)
  const hydrated = useHydrated()
  const buttons = useRef<Partial<Record<Edition, HTMLButtonElement | null>>>({})
  // Until something's pressed: whichever was being walked before a reload.
  const shown = open === undefined ? (hydrated ? (KINDS.find(({ edition }) => walkUnderWay('link', edition))?.edition ?? null) : null) : open

  function close(edition: Edition) {
    forgetWalk('link', edition)
    setOpen(null)
    requestAnimationFrame(() => buttons.current[edition]?.focus())
  }

  return (
    <section aria-labelledby="your-players-heading" className="mt-6 scroll-mt-6 border border-sand-300 bg-sand-100/50 p-5 sm:p-6" id="your-players">
      <h3 className="font-display text-xl text-sea-950" id="your-players-heading">
        Your players
      </h3>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-500">
        You add a player by walking to two spots in the game, so nobody can pretend to be you.
      </p>
      <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[repeat(2,minmax(0,1fr))]">
        {KINDS.map(({ edition, label, plays }) => {
          const name = names[edition]
          return (
            <li
              className={cn('flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 border bg-sand-50 px-4 py-3', name ? 'border-sand-300' : 'border-dashed border-ink-400/60')}
              key={edition}
            >
              <div className="min-w-0">
                <p className="text-[13px] text-ink-500">
                  {label}, {plays}
                </p>
                <p className={cn('[overflow-wrap:anywhere]', name ? 'font-semibold text-ink-900' : 'text-ink-500')}>{name ?? 'None yet'}</p>
              </div>
              <button
                aria-expanded={shown === edition}
                aria-label={shown === edition ? undefined : name ? `Change your ${label} player` : `Add your ${label} player`}
                className={cn(
                  'inline-flex min-h-11 items-center px-4 text-sm font-semibold transition-colors',
                  name || shown === edition ? 'border border-sea-700/40 text-sea-800 hover:border-sea-700 hover:bg-sea-100/60' : 'bg-sea-800 text-sand-50 hover:bg-sea-700',
                )}
                onClick={() => {
                  setAdded(null)
                  if (shown === edition) close(edition)
                  else setOpen(edition)
                }}
                ref={(node) => {
                  buttons.current[edition] = node
                }}
                type="button"
              >
                {shown === edition ? 'Cancel' : name ? 'Change' : 'Add'}
              </button>
            </li>
          )
        })}
      </ul>
      <p className={cn('text-sm font-semibold text-sea-800', added && 'mt-4')} role="status">
        {added ? `${added} is on your account.` : ''}
      </p>
      {shown ? (
        <div className="mx-auto mt-6 max-w-2xl" key={shown}>
          <Walk
            intro={
              <p className="mt-2 text-[15px] leading-relaxed text-ink-500">
                {names[shown] ? `This takes the place of ${names[shown]}. ` : ''}
                Be online {shown === 'java' ? 'on Java' : 'on Bedrock'} as the player you want to add. Never walk because someone else asked you to.
              </p>
            }
            not={names[shown] ? [names[shown]] : []}
            only={shown}
            purpose="link"
          >
            {(walk, again) => (
              <Link
                again={again}
                instead={names[shown]}
                onLinked={() => {
                  setAdded(walk.player)
                  close(shown)
                }}
                walk={walk}
              />
            )}
          </Walk>
        </div>
      ) : null}
    </section>
  )
}

function Link({ walk, instead, again, onLinked }: { walk: WalkState; instead: string | null; again: (why?: string) => void; onLinked: () => void }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function link() {
    setPending(true)
    setMessage(null)
    try {
      const answer = await linkPlayer(walk.token)
      if (!mounted.current) return
      if (answer.ok) {
        onLinked()
        router.refresh()
        return
      }
      if (answer.over) {
        again(answer.message)
        return
      }
      setMessage(answer.message ?? null)
    } catch {
      setMessage('We couldn’t reach the site. Check your connection and try again.')
    }
    setPending(false)
  }

  return (
    <form
      className="border border-t-0 border-sand-300 bg-sand-50 p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (!pending) void link()
      }}
    >
      <div role="alert">
        {message ? (
          <p className="mb-4 border border-coral-600/40 bg-coral-600/5 px-3.5 py-2.5 text-sm leading-relaxed text-coral-700">{message}</p>
        ) : null}
      </div>
      <SubmitButton className="min-h-12 w-full [overflow-wrap:anywhere] sm:w-auto" pending={pending} pendingLabel="Adding…">
        {instead ? `Put ${walk.player} in place of ${instead}` : `Add ${walk.player} to my account`}
      </SubmitButton>
    </form>
  )
}
