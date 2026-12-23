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
import { Icon } from '../maps/ui/icons'
import type { MoreFound } from '../maps/ui/Search'
import { hashOf, subjectOf, type Subject } from './words'

/**
 * Azeegle GovSec on Azeegle Maps, as much of it as the map carries for
 * everyone: whether to offer it, which is to a cleared account alone, and
 * the way in. For anyone else `useGovSec` is null, so nothing of it is
 * drawn and nothing asked for. Its code (./map.tsx) and the report are
 * fetched once, when a cleared reader first opens it, and never polled.
 *
 * What it's about is what the map has selected: a nation's page shows that
 * nation, a town's its nation, none everyone. All that GovSec adds is what
 * lies over the page: a list, and a player over that. Whatever is opened
 * next takes both away, and so does the browser's back.
 *
 * The report lives in this page's memory and nowhere else: not in the
 * address, the browser's storage or a cached page; and a player opened has
 * a step of their own in the history, but no name there. Nor does the
 * address say where the map stands while GovSec is open (MapsShell.tsx),
 * since the map is then flown to where players are.
 */

/** Listed over the page: the players at a mark, one gathering, those under one mark, a usual route, or, with nothing selected, all the layer draws. */
export type GovSecList = { kind: 'here'; at: string; names: string[] } | { kind: 'gathering'; key: string } | { kind: 'gatherings'; keys: string[] } | { kind: 'route'; key: string } | { kind: 'everyone' }

/** The hour of the day (UTC) the layer shows, null for any; and what it draws of those it's about. */
export type GovSecView = { hour: number | null; draw: 'places' | 'gatherings' | 'routes' }

type Chunk = typeof import('./map')

/** What lies over the page: a player, over the lists they were come to by. */
type Over = { person: string | null; lists: GovSecList[] }
const NOTHING: Over = { person: null, lists: [] }

export type GovSec = {
  status: 'idle' | 'asking' | 'ready' | 'none' | 'refused' | 'down'
  report: Report | null
  chunk: Chunk | null
  /** Whether the layer is on the map. */
  on: boolean
  /** Whether something else has the map to itself (the war view), and the layer waits. */
  waits: boolean
  open: () => void
  close: () => void
  /** Fetches the code and the report, if they haven't been, without turning the layer on. */
  load: () => void
  person: string | null
  list: GovSecList | null
  /** The list that `back` goes to. */
  beneath: GovSecList | null
  openPerson: (name: string) => void
  /** `within`, from another list, which it then goes back to. */
  openList: (list: GovSecList, within?: boolean) => void
  back: () => void
  /** Back to the page beneath. With `replacing`, another page is about to be opened: says whether it's to take the place of a step in the history. */
  leave: (replacing?: boolean) => boolean
  /** What had the focus as the page was covered, to have it back. */
  opener: { current: Element | null }
  /** Brings the page's own part of GovSec into view. */
  reveal: () => void
  /** The page whose section is unfolded while the layer is off. */
  unfolded: string | null
  unfold: (page: string) => void
  /** What lies over the page, by name. */
  title: string | null
  /** For the map's search: players on record who aren't online. */
  more: MoreFound
  view: Store<GovSecView>
  /** Whether they're cleared for Azania's own, too. */
  home: boolean
}

const HASH = '#govsec'
/** The heading `reveal` goes to. */
export const HERE = 'gs-here'

const titleOf = ({ person, lists }: Over) => {
  const list = lists.at(-1)
  if (person || !list) return person
  return list.kind === 'here' ? list.at : list.kind === 'route' ? 'A usual route' : list.kind === 'everyone' ? 'Everyone on record' : 'Where people gather'
}

export function useGovSec({ session, away, busy, onOpen, onOver, onArrive }: {
  /** The account as /session gave it. */
  session: unknown
  /** While something else has the map to itself (the war view), the layer waits. */
  away: boolean
  /** While a page is on its way, the history is left alone. */
  busy: boolean
  onOpen: () => void
  /** Something is shown in the panel. */
  onOver: () => void
  /** Sent from /govsec for a town or a nation. */
  onArrive: (subject: Subject) => void
}): GovSec | null {
  const clearance = clearanceOf(session)
  const cleared = clearance !== null
  const home = clearance?.home ?? false
  const [chosen, setChosen] = useState(false)
  const [over, setOver] = useState(NOTHING)
  const [unfolded, unfold] = useState<string | null>(null)
  const [got, setGot] = useState<Pick<GovSec, 'status' | 'report' | 'chunk'>>({ status: 'idle', report: null, chunk: null })
  const view = useMemo(() => createStore<GovSecView>({ hour: null, draw: 'places' }), [])
  const opener = useRef<Element | null>(null)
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

  const handlers = useRef({ busy, onOpen, onOver, onArrive })
  useEffect(() => {
    handlers.current = { busy, onOpen, onOver, onArrive }
  })
  const open = useCallback(() => {
    handlers.current.onOpen()
    setChosen(true)
    load()
  }, [load])
  const lay = useCallback(
    (next: (current: Over) => Over) => {
      open()
      setOver((current) => next(current))
      // Under the address it already has, and saying nothing of what was opened.
      if (!window.history.state?.over) {
        opener.current = document.activeElement
        if (!handlers.current.busy) window.history.pushState({ ...window.history.state, over: true }, '', window.location.href)
      }
      handlers.current.onOver()
    },
    [open],
  )
  const openPerson = useCallback((name: string) => lay(({ lists }) => ({ person: name, lists })), [lay])
  const openList = useCallback((list: GovSecList, within = false) => lay(({ lists }) => ({ person: null, lists: within ? [...lists, list] : [list] })), [lay])
  const back = useCallback(() => setOver(({ person, lists }) => ({ person: null, lists: person ? lists : lists.slice(0, -1) })), [])
  const leave = useCallback((replacing = false) => {
    setOver(NOTHING)
    const step = Boolean(window.history.state?.over)
    if (step && !replacing && !handlers.current.busy) window.history.back()
    return step
  }, [])
  const close = useCallback(() => {
    setChosen(false)
    leave()
  }, [leave])
  const reveal = useCallback(() => {
    handlers.current.onOver()
    window.requestAnimationFrame(() => document.getElementById(HERE)?.focus())
  }, [])
  useEffect(() => {
    if (!cleared) return
    const drop = () => setOver(NOTHING)
    window.addEventListener('popstate', drop)
    return () => window.removeEventListener('popstate', drop)
  }, [cleared])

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
    if (sent.subject?.kind === 'player') openPerson(sent.subject.name)
    else if (sent.subject) handlers.current.onArrive(sent.subject)
  }, [cleared, open, openPerson])

  const more = useCallback<MoreFound>(
    (query) => {
      const { status, report, chunk } = got
      if (status === 'none' || status === 'refused') return []
      if (report && chunk) return chunk.found(report, query).map((one) => ({ ...one, act: () => openPerson(one.title) }))
      return [
        {
          title: status === 'asking' ? 'Opening GovSec’s record…' : 'Look in GovSec’s record',
          subtitle: status === 'down' ? 'It couldn’t be reached. Try again' : 'For players who aren’t online',
          icon: <AzeegleSymbol className="h-5 w-5 text-azeegle-sea" />,
          act: load,
          last: true,
        },
      ]
    },
    [got, load, openPerson],
  )

  return useMemo(() => {
    if (!cleared) return null
    const { person, lists } = away ? NOTHING : over
    return {
      ...got,
      on: chosen && !away,
      waits: away,
      open,
      close,
      load,
      person,
      list: person ? null : (lists.at(-1) ?? null),
      beneath: lists.at(person ? -1 : -2) ?? null,
      openPerson,
      openList,
      back,
      leave,
      opener,
      reveal,
      unfolded,
      unfold,
      title: titleOf({ person, lists }),
      more,
      view,
      home,
    }
  }, [cleared, away, over, got, chosen, open, close, load, openPerson, openList, back, leave, reveal, unfolded, more, view, home])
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

/** Its key on the map, once it has come; until then, or if it can't, what's happening. `room`, on a phone: whether the sheet leaves the key room to unfold, which `onRoom` asks for. */
export function GovSecKey({ compact, room, onRoom }: { compact: boolean; room: boolean; onRoom: () => void }) {
  const govsec = useMapsIfAny()?.govsec
  if (!govsec?.on) return null
  if (govsec.status === 'ready' && govsec.chunk) return <govsec.chunk.Key compact={compact} key={compact ? 'strip' : 'key'} onRoom={onRoom} room={room} />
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
 * GovSec's part of a town's or a nation's page: nothing at all for a reader
 * who isn't cleared. Each page has two places for it, of which one is
 * filled: near its head (`lead`), open, while the layer is on; and lower
 * down, a line to unfold, while it's off, so that looking about the map
 * doesn't ask for it. `ours`, on Azania's own page: for a director alone.
 */
export function GovSecSlot({ subject, className, ours, lead = false }: { subject: Subject; className?: string; ours?: boolean; lead?: boolean }) {
  const maps = useMapsIfAny()
  const govsec = maps?.govsec
  if (!govsec || (ours && !govsec.home)) return null
  const leads = govsec.on && maps.selection !== null
  if (leads !== lead) return null
  if (leads || govsec.unfolded === hashOf(subject)) {
    if (govsec.status === 'ready' && govsec.chunk) return <govsec.chunk.Slot leads={leads} subject={subject} />
    return leads ? null : <Waiting className={className} govsec={govsec} />
  }
  return (
    <div className={className}>
      <button
        aria-expanded={false}
        className="flex min-h-11 w-full items-center gap-2.5 border-y border-sand-300 text-left text-[15px] text-ink-700 hover:text-sea-900 focus-visible:outline-saffron-500"
        onClick={() => {
          govsec.unfold(hashOf(subject))
          govsec.load()
        }}
        type="button"
      >
        <AzeegleSymbol className="h-4 w-4 text-azeegle-sea" />
        <span className="flex-1">From GovSec</span>
        <Icon className="h-4 w-4 text-ink-500" name="chevron" />
      </button>
    </div>
  )
}

const CARD = 'gs-card flex flex-wrap items-center gap-x-3 gap-y-1 border border-sand-300 bg-sand-50 px-3 py-2 text-[15px] text-ink-900'
const Waiting = ({ govsec, className }: { govsec: GovSec; className?: string }) => (
  <div className={cn(CARD, className)} role="status">
    <Trouble govsec={govsec} />
  </div>
)

/** The way from a player on the map to their file. In the war view, which opening it would leave, a few lines of it instead. */
export function GovSecPlayer({ name, className, ours, onOpened }: { name: string; className?: string; /** One of Azania's own residents: for a director alone. */ ours?: boolean; onOpened?: () => void }) {
  const govsec = useMapsIfAny()?.govsec
  if (!govsec || (ours && !govsec.home)) return null
  if (govsec.waits && govsec.status !== 'idle') return govsec.status === 'ready' && govsec.chunk ? <govsec.chunk.Lines className={cn(CARD, className)} name={name} /> : <Waiting className={className} govsec={govsec} />
  return (
    <div className={className}>
      <TextButton
        className={cn('w-full px-2 py-1.5', govsec.waits && 'gs-card')}
        onClick={() => {
          if (govsec.waits) return govsec.load()
          onOpened?.()
          govsec.openPerson(name)
        }}
      >
        <AzeegleSymbol className="h-4 w-4" />
        {govsec.waits ? 'What GovSec knows' : 'Open file'}
      </TextButton>
    </div>
  )
}
