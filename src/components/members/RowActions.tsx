'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'

import { cn } from '@/blocks/components/shared'

import { send } from './post'

/**
 * The buttons beside a place on the account page: putting back what was
 * taken off the map, and whose place it is. The server decides each time
 * (src/collections/maps/shared.ts, src/lib/ownership.ts); its answer, when
 * it's no, is said right there. When it's yes the list is read again.
 */

type Action = {
  label: string
  /** For a screen reader, with the place's name in it. */
  says: string
  main?: boolean
  /** Asked before it's done, with the words of the button that does it. */
  sure?: { question: string; yes: string }
  run: () => Promise<string | null>
}

const button =
  'inline-flex min-h-10 items-center justify-center px-3.5 text-[13px] font-semibold transition-colors aria-disabled:cursor-wait aria-disabled:opacity-60'
const looks = (main?: boolean) =>
  cn(button, main ? 'bg-sea-800 text-sand-50 hover:bg-sea-700' : 'border border-sea-700/40 text-sea-800 hover:border-sea-700 hover:bg-sea-100/60')

function Actions({ actions }: { actions: Action[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [refreshing, refresh] = useTransition()
  const [refusal, setRefusal] = useState<string | null>(null)
  const [asking, setAsking] = useState<Action | null>(null)
  const yes = useRef<HTMLButtonElement>(null)
  const first = useRef<HTMLButtonElement>(null)
  const waiting = busy || refreshing

  useEffect(() => {
    if (asking) yes.current?.focus()
  }, [asking])

  async function run(action: Action) {
    if (waiting) return
    setBusy(true)
    setRefusal(null)
    const answer = await action.run()
    setBusy(false)
    setAsking(null)
    if (answer) setRefusal(answer)
    else refresh(() => router.refresh())
  }

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      {asking?.sure ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-ink-700" id="sure">
            {asking.sure.question}
          </span>
          <button aria-describedby="sure" aria-disabled={waiting || undefined} className={looks(true)} onClick={() => run(asking)} ref={yes} type="button">
            {asking.sure.yes}
          </button>
          <button
            className={looks()}
            onClick={() => {
              setAsking(null)
              requestAnimationFrame(() => first.current?.focus())
            }}
            type="button"
          >
            Keep it
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {actions.map((action, n) => (
            <button
              aria-disabled={waiting || undefined}
              aria-label={action.says}
              className={looks(action.main)}
              key={action.label}
              onClick={() => (waiting ? undefined : action.sure ? setAsking(action) : run(action))}
              ref={n === 0 ? first : undefined}
              type="button"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
      <div role="alert">{refusal ? <p className="max-w-xs text-[13px] leading-snug text-coral-700 sm:text-right">{refusal}</p> : null}</div>
    </div>
  )
}

export function PutBack({ collection, id, name }: { collection: 'places' | 'roads' | 'events'; id: number; name: string }) {
  return (
    <Actions
      actions={[
        {
          label: 'Put back',
          says: `Put ${name} back on the map`,
          run: async () => {
            const refusal = await send('PATCH', `/api/${collection}/${id}?trash=true&depth=0`, { deletedAt: null })
            // The pages that show it, made again now rather than within a quarter of an hour. It's back either way.
            if (!refusal) await send('POST', '/maps/revalidate', { feature: { collection, id } })
            return refusal
          },
        },
      ]}
    />
  )
}

const ownership = (place: number, act: string) => () => send('POST', '/maps/ownership', { place, act })

/** A place that's theirs, or (`company`) a company's they keep: they can give it up. */
export function LetGo({ id, name, company }: { id: number; name: string; company: string | null }) {
  return (
    <Actions
      actions={[
        company
          ? {
              label: 'Not ours any more',
              says: `${name} doesn’t belong to ${company} any more`,
              // Said first, since the place stops being its shop as well.
              sure: { question: 'Give it up? The company’s name comes off the place too.', yes: 'Yes, give it up' },
              run: ownership(id, 'release'),
            }
          : {
              label: 'Not mine any more',
              says: `${name} isn’t mine any more`,
              sure: { question: 'Give it up?', yes: 'Yes, give it up' },
              run: ownership(id, 'release'),
            },
      ]}
    />
  )
}

/** One they've asked for and wait on. */
export function StopAsking({ id, name }: { id: number; name: string }) {
  return <Actions actions={[{ label: 'Never mind', says: `Stop asking for ${name}`, run: ownership(id, 'withdraw') }]} />
}

/** A mayor's answer to a resident who says a place is theirs, or (`company`) a company's. The server gives it to whichever they asked for. */
export function Answer({ id, name, player, company, mayGrant }: { id: number; name: string; player: string; company: string | null; mayGrant: boolean }) {
  const whose = company ?? player
  return (
    <Actions
      actions={[
        ...(mayGrant ? [{ label: company ? 'Yes, it does' : 'Yes, it’s theirs', says: `Yes, ${name} belongs to ${whose}`, main: true, run: ownership(id, 'grant') }] : []),
        { label: 'No', says: `No, ${name} doesn’t belong to ${whose}`, run: ownership(id, 'decline') },
      ]}
    />
  )
}
