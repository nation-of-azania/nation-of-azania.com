'use client'

import { useEffect, useRef, useState } from 'react'

import { confirmPlayer, refusePlayer } from '@/app/(frontend)/confirm/actions'
import { cn } from '@/blocks/components/shared'
import { CheckMark } from '@/components/members/FormControls'
import { LinkButton } from '@/components/site/LinkButton'

/**
 * The one question of the confirm page, and its two answers: yes, that
 * player posted this code (the name goes on the account), or no, it wasn't
 * them (the account stays, without a player). Afterwards it says what
 * happened and leads on to whoever has waited longest.
 */

type Props = {
  player: string
  code: string
  /** The name is on another account already: it can't be confirmed. */
  taken: boolean
  /** Who to go on to: the code of whoever else has waited longest, and how many wait. */
  next: { code: string; left: number } | null
}

const button = 'inline-flex min-h-12 items-center justify-center px-5 text-sm font-semibold tracking-wide transition-colors aria-disabled:cursor-wait aria-disabled:opacity-70 [overflow-wrap:anywhere]'
const primary = 'bg-sea-800 text-sand-50 hover:bg-sea-700'
const outline = 'border border-sea-700/40 text-sea-800 hover:border-sea-700 hover:bg-sea-100/60'

export function Decide({ player, code, taken, next }: Props) {
  const [pending, setPending] = useState<'yes' | 'no' | null>(null)
  const [sure, setSure] = useState(false)
  const [done, setDone] = useState<'yes' | 'no' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const result = useRef<HTMLHeadingElement>(null)
  const refuse = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (done) result.current?.focus()
  }, [done])
  useEffect(() => {
    if (sure) refuse.current?.focus()
  }, [sure])

  async function decide(answer: 'yes' | 'no') {
    if (pending) return
    setPending(answer)
    setMessage(null)
    try {
      const said = await (answer === 'yes' ? confirmPlayer : refusePlayer)(code)
      if (said.ok) setDone(answer)
      else setMessage(said.message)
    } catch {
      setMessage('We couldn’t reach the site. Check your connection and try again.')
    }
    setPending(null)
  }

  if (done) {
    return (
      <div className="border-t border-sand-300 px-5 py-6 sm:px-6">
        <div role="status">
          <h2 className="flex items-start gap-2.5 font-display text-2xl leading-tight text-sea-950 outline-none [overflow-wrap:anywhere]" ref={result} tabIndex={-1}>
            {done === 'yes' ? <CheckMark className="mt-1.5 size-5 shrink-0 text-sea-700" /> : null}
            {done === 'yes' ? `Confirmed: ${player} is on the account` : 'Turned down'}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-700">
            {done === 'yes'
              ? 'They’ll see it on their page the next time they open it, and can draw in their town from now on.'
              : `The account stays, without a player, and ${code} no longer works. Its owner can say a name again and gets a new code.`}
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {next ? (
            <LinkButton className="min-h-12" href={`/confirm/${next.code}`} prefetch={false} variant="primary">
              Next: {next.left === 1 ? 'one more waits' : `${next.left} more wait`}
            </LinkButton>
          ) : null}
          <LinkButton className="min-h-12" href="/confirm" prefetch={false} variant={next ? 'outline' : 'primary'}>
            {next ? 'See everyone who waits' : 'Nobody else waits: back to the list'}
          </LinkButton>
        </div>
      </div>
    )
  }

  return (
    <div className="border-t border-sand-300 px-5 py-6 sm:px-6">
      <h2 className="font-display text-2xl leading-tight text-sea-950 [overflow-wrap:anywhere]">
        Did {player} post <span className="whitespace-nowrap font-mono text-[0.9em] font-semibold tracking-[0.08em]">{code}</span>?
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-700">
        Look at who sent it: the name the game’s chat shows, or the Discord account you know this player by. Anyone can type a name; what
        counts is that the player posted the code themselves.
      </p>
      <div aria-atomic="true" role="alert">
        {message ? <p className="mt-4 border border-coral-600/40 bg-coral-600/5 px-3.5 py-2.5 text-sm leading-relaxed text-coral-700">{message}</p> : null}
      </div>
      {sure ? (
        <div className="mt-5 border-l-4 border-coral-600 bg-coral-600/5 px-4 py-4">
          <p className="text-sm leading-relaxed text-ink-700">
            Turn it down? The account stays, without a player, and this code stops working. Its owner can say a name again.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button aria-disabled={pending ? true : undefined} className={cn(button, primary)} onClick={() => void decide('no')} ref={refuse} type="button">
              {pending === 'no' ? 'Turning down…' : 'Yes, turn it down'}
            </button>
            <button className={cn(button, outline)} onClick={() => setSure(false)} type="button">
              Go back
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {taken ? null : (
            <button aria-disabled={pending ? true : undefined} className={cn(button, primary)} onClick={() => void decide('yes')} type="button">
              {pending === 'yes' ? 'Confirming…' : `Yes, ${player} posted it`}
            </button>
          )}
          <button className={cn(button, outline)} onClick={() => setSure(true)} type="button">
            {taken ? 'Turn it down' : 'No, it wasn’t them'}
          </button>
        </div>
      )}
    </div>
  )
}
