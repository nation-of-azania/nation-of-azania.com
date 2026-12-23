'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { clearanceOf } from '@/access/govsec'
import { cn } from '@/blocks/components/shared'
import type { Report } from '@/govsec/report'

import { AzeegleSymbol } from '../azeegle/Wordmark'
import { useMapsIfAny } from '../maps/context'
import { createStore, type Store } from '../maps/hooks'
import { BUTTON, TextButton } from '../maps/ui/chrome'
import { Hint } from '../maps/ui/Hint'
import { subjectOf, type Subject } from './words'

/**
 * Azeegle GovSec on Azeegle Maps, as much of it as the map carries for
 * everyone: whether to offer it, which is to a cleared account alone, and
 * the way in. For anyone else `useGovSec` is null, so nothing of it is
 * drawn and nothing asked for. Its code (./map.tsx) and the report are
 * fetched once, when a cleared reader first opens it, and never polled.
 *
 * The report lives in this page's memory and nowhere else: not in the
 * address, the browser's storage or a cached page. Nor does the address say
 * where the map stands while GovSec is open (MapsShell.tsx), since the map
 * is then flown to where players are.
 */

/** What the reader has open in the panel: a player's file, the players at a mark, or everyone on at the hour; one gathering, some of them (null for all shown), or the routes, one of them pressed. */
export type GovSecPick = { kind: 'player'; name: string } | { kind: 'here'; at: string; names: string[] } | { kind: 'list' } | { kind: 'gathering'; key: string } | { kind: 'gatherings'; keys: string[] | null } | { kind: 'routes'; key: string | null }

/** The hour of the day (UTC) the layer shows, null for any; and the one nation it shows: null for everyone abroad, `HOME` (./words.ts) for Azania's own; and what of them it draws. */
export type GovSecView = { hour: number | null; nation: string | null; draw: 'places' | 'gatherings' | 'routes' }

type Chunk = typeof import('./map')

export type GovSec = {
  status: 'idle' | 'asking' | 'ready' | 'none' | 'refused' | 'down'
  report: Report | null
  chunk: Chunk | null
  /** Whether the layer is on the map. */
  on: boolean
  open: (view?: Partial<GovSecView>) => void
  close: () => void
  /** Fetches the code and the report, if they haven't been, without turning the layer on. */
  load: () => void
  pick: GovSecPick | null
  setPick: (pick: GovSecPick | null) => void
  view: Store<GovSecView>
  /** Whether they're cleared for Azania's own, too. */
  home: boolean
}

const HASH = '#govsec'

export function useGovSec({ session, page, away, onOpen, onPick }: {
  /** The account as /session gave it. */
  session: unknown
  /** The page open in the panel: another one opened takes a pick's place. */
  page: string
  /** While something else has the map to itself (the war view), the layer waits. */
  away: boolean
  onOpen: () => void
  onPick: () => void
}): GovSec | null {
  const clearance = clearanceOf(session)
  const cleared = clearance !== null
  const home = clearance?.home ?? false
  const [chosen, setChosen] = useState(false)
  const [picked, setPicked] = useState<{ pick: GovSecPick; page: string } | null>(null)
  const [got, setGot] = useState<Pick<GovSec, 'status' | 'report' | 'chunk'>>({ status: 'idle', report: null, chunk: null })
  const view = useMemo(() => createStore<GovSecView>({ hour: null, nation: null, draw: 'places' }), [])
  const asked = useRef(false)
  const load = useCallback(() => {
    if (asked.current) return
    asked.current = true
    setGot((current) => ({ ...current, status: 'asking' }))
    const reading = fetch('/govsec/report', { cache: 'no-store', credentials: 'same-origin' }).then(async (response) => {
      if (response.status === 404) return 'refused' as const
      if (!response.ok) throw new Error(String(response.status))
      return ((await response.json()) as { report: Report | null }).report
    })
    Promise.all([import('./map'), reading]).then(
      ([chunk, report]) =>
        setGot(report === 'refused' ? { status: 'refused', report: null, chunk } : { status: report ? 'ready' : 'none', report, chunk }),
      () => {
        // To be asked again, by hand.
        asked.current = false
        setGot({ status: 'down', report: null, chunk: null })
      },
    )
  }, [])

  const handlers = useRef({ onOpen, onPick, page })
  useEffect(() => {
    handlers.current = { onOpen, onPick, page }
  })
  const setPick = useCallback((pick: GovSecPick | null) => {
    setPicked(pick && { pick, page: handlers.current.page })
    if (pick) handlers.current.onPick()
  }, [])
  const open = useCallback(
    (to?: Partial<GovSecView>) => {
      handlers.current.onOpen()
      if (to) view.set({ ...view.get(), ...to })
      setChosen(true)
      load()
    },
    [load, view],
  )
  const close = useCallback(() => {
    setChosen(false)
    setPicked(null)
  }, [])

  // Sent from /govsec ("/maps#govsec", "/maps#govsec/player/<name>"): kept from the first moment, since the map soon
  // writes its own address, and acted on once the account is known to be cleared.
  const arrival = useRef<{ subject: Subject | null } | null>(null)
  useEffect(() => {
    const { hash } = window.location
    if (hash === HASH || hash.startsWith(`${HASH}/`)) arrival.current = { subject: subjectOf(hash.slice(HASH.length + 1)) }
  }, [])
  useEffect(() => {
    const sent = arrival.current
    if (!cleared || !sent) return
    arrival.current = null
    // Read once, and dropped: a name isn't left standing in the map's address.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    open()
    if (sent.subject?.kind === 'player') setPick({ kind: 'player', name: sent.subject.name })
  }, [cleared, open, setPick])

  const on = chosen && !away
  const pick = !away && picked?.page === page ? picked.pick : null
  return useMemo(() => (cleared ? { ...got, on, open, close, load, pick, setPick, view, home } : null), [cleared, got, on, open, close, load, pick, setPick, view, home])
}

/** GovSec's button, beside the map's others: Azeegle's lamp, lit. */
export function GovSecButton({ govsec }: { govsec: GovSec | null }) {
  if (!govsec) return null
  const label = govsec.on ? 'Hide Azeegle GovSec' : 'Azeegle GovSec: where players are usually seen'
  return (
    <Hint described={false} text={label}>
      <button aria-label={label} aria-pressed={govsec.on} className={cn(BUTTON, 'h-10 w-10')} onClick={() => (govsec.on ? govsec.close() : govsec.open())} type="button">
        <AzeegleSymbol className="h-6 w-6" />
      </button>
    </Hint>
  )
}

/** Its key on the map, once it has come; until then, or if it can't, what's happening. */
export function GovSecKey({ compact }: { compact: boolean }) {
  const govsec = useMapsIfAny()?.govsec
  if (!govsec?.on) return null
  if (govsec.status === 'ready' && govsec.chunk) return <govsec.chunk.Key compact={compact} />
  return (
    <div className="pointer-events-auto flex w-[20rem] max-w-full items-center gap-3 border border-sand-300 bg-sand-50 px-3 py-2 text-[15px] leading-snug text-ink-900 shadow-[0_2px_8px_rgba(22,25,31,0.18)]" role="status">
      <Trouble govsec={govsec} />
      <TextButton className="shrink-0 px-2 py-1" onClick={govsec.close}>
        Close
      </TextButton>
    </div>
  )
}

function Trouble({ govsec }: { govsec: GovSec }): ReactNode {
  if (govsec.status === 'refused') return <span className="flex-1">GovSec doesn’t know you any more. Sign in again.</span>
  if (govsec.status === 'none') return <span className="flex-1">GovSec hasn’t made its first report yet.</span>
  if (govsec.status === 'down')
    return (
      <>
        <span className="flex-1">GovSec couldn’t be reached.</span>
        <TextButton className="shrink-0 px-2 py-1" onClick={govsec.load}>
          Try again
        </TextButton>
      </>
    )
  return <span className="flex-1">Opening GovSec…</span>
}

/**
 * GovSec's part of a panel on the map: a section of a town's or a nation's
 * page, or a few lines on a player's card. Nothing at all for a reader who
 * isn't cleared; for one who is, a button until the report has been
 * fetched, so that looking about the map doesn't ask for it. `ours`, on one
 * of Azania's own residents: for a director alone.
 */
export function GovSecSlot({ subject, className, ours }: { subject: Subject; className?: string; ours?: boolean }) {
  const govsec = useMapsIfAny()?.govsec
  if (!govsec || (ours && !govsec.home)) return null
  if (govsec.status === 'ready' && govsec.chunk) return <govsec.chunk.Slot className={className} subject={subject} />
  return (
    <div className={cn('gs-card flex flex-wrap items-center gap-x-3 gap-y-1 border border-sand-300 bg-sand-50 px-3 py-2 text-[15px] text-ink-900', className)}>
      {govsec.status === 'idle' ? (
        <TextButton className="w-full px-2 py-1" onClick={govsec.load}>
          <AzeegleSymbol className="h-4 w-4" />
          What GovSec knows
        </TextButton>
      ) : (
        <Trouble govsec={govsec} />
      )}
    </div>
  )
}
