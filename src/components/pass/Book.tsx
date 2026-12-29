'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { useMediaQuery } from '@/components/maps/hooks'
import { eventHref, placeHref } from '@/maps/url'
import { hashOf, inkOf, kindLabel, PAPER, seedOf, shapeOf, spokenDate, type StampShape } from '@/pass/look'
import { passHref, setsOf, type Pass, type PassPlace, type ShownStamp, type Stamp as StampOf, type StampSet } from '@/pass/pass'

import { change, load, PassError, useOwn } from './own'
import { Stamp, stampLabel } from './Stamp'

/**
 * The pass as an open book: a title page, then the stamps in the order
 * they were made, six to a page, two pages at a time (one on a phone);
 * the sets down its edge like an index, each opening its own pages with
 * what's still to stamp drawn as outlines, and the events one was at have
 * pages of their own. (The sets are where stamp books will go: a book picked
 * up at a place, filled, and sealed.) One's own (the browser asks
 * for it once, as the page opens) or one that's shown (it came with the
 * page). Only the pages open are drawn, so a pass of any length is as
 * light as one of twelve stamps.
 */

/** A stamp as the book draws it: `date` the day in one's own pass, the month in one that's shown. */
type Inked = {
  id: number
  place: number | null
  event: number | null
  name: string
  category: StampOf['category']
  town: string | null
  date: string | null
  first: boolean
  /** In one's own pass: what they've made of the place, the stars they gave or until when a review can still be written. */
  review?: Made
}
type Made = { stars: number | null; until: number | null }
type Item = { key: string; stamp: Inked } | { key: string; ghost: PassPlace } | { key: string; next: 'first' | 'next' }
type Leaf = { kind: 'title' } | { kind: 'start' } | { kind: 'blank' } | { kind: 'stamps'; items: Item[] }

const PER_PAGE = 6
const COLUMNS = [29, 71]
const ROWS = [23, 50, 77]
const WIDTHS: Record<StampShape, number> = { event: 42, round: 37, scallop: 37, sun: 38, arch: 31, hex: 38, oval: 46, box: 47, plate: 45, ticket: 47, lozenge: 48 }

const ownStamp = (stamp: StampOf, reviews: Pass['reviews']): Inked => {
  const made = stamp.place === null ? undefined : reviews.find(({ place }) => place === stamp.place)
  return { ...stamp, date: stamp.on, review: made && (made.stars || (made.until && made.until > Date.now())) ? made : undefined }
}
const shownStamp = (stamp: ShownStamp): Inked => ({ ...stamp, date: stamp.month })

/** Where a stamp lands in its place on the page: a little off, as a hand does it, by what its wear goes by too. */
function spot(index: number, seed: number | string): CSSProperties {
  const hash = hashOf(`spot-${seed}`)
  const dx = ((hash % 9) - 4) * 0.8
  const dy = (((hash >>> 6) % 7) - 3) * 0.8
  return { left: `${COLUMNS[index % 2] + dx}%`, top: `${ROWS[Math.floor(index / 2) % 3] + dy}%` }
}

export type BookProps = {
  places: PassPlace[]
  towns: { id: number; name: string }[]
  /** A pass that's shown, as the page was made with it; without one, the book is the reader's own. */
  shown?: { player: string; stamps: ShownStamp[] }
}

export function Book({ places, towns, shown }: BookProps) {
  const own = useOwn()
  useEffect(() => {
    if (!shown) void load(true)
  }, [shown])

  const status = shown ? 'here' : own.status
  // Signed out, the book is a specimen: the places' own stamps, nobody's.
  const specimen = status === 'out'
  // Only once the server has said whose it is: what the browser kept may be of whoever was here before.
  const pass = !shown && own.status === 'here' ? own.pass : null
  const player = shown ? shown.player : (pass?.player ?? null)
  const inked: Inked[] = useMemo(() => (shown ? shown.stamps.map(shownStamp) : (pass?.stamps ?? []).map((stamp) => ownStamp(stamp, pass?.reviews ?? []))), [shown, pass])
  const sets = useMemo(() => setsOf(places, towns, inked), [places, towns, inked])
  const samples = useMemo(() => (specimen ? sampleOf(places) : []), [specimen, places])

  const two = useMediaQuery('(min-width: 768px)', true)
  const [view, setView] = useState<string>('all')
  const [at, setAt] = useState(0)
  const [turned, setTurned] = useState<'next' | 'back' | null>(null)
  const [held, setHeld] = useState<Inked | null>(null)
  const set = sets.find(({ key }) => key === view) ?? null
  /** The events they were at: pages of their own, beside the sets. */
  const days = useMemo(() => inked.filter(({ category }) => category === 'event'), [inked])
  const onlyDays = view === 'events' && days.length > 0

  const leaves: Leaf[] = useMemo(() => {
    const chunk = (items: Item[]): Leaf[] => Array.from({ length: Math.ceil(items.length / PER_PAGE) }, (_, index) => ({ kind: 'stamps', items: items.slice(index * PER_PAGE, (index + 1) * PER_PAGE) }))
    if (set) {
      const byPlace = new Map(inked.flatMap((stamp) => (stamp.place === null ? [] : [[stamp.place, stamp] as const])))
      const byId = new Map(places.map((place) => [place.id, place]))
      return chunk(
        set.places.flatMap((id): Item[] => {
          const stamp = byPlace.get(id)
          const place = byId.get(id)
          return stamp ? [{ key: `s${stamp.id}`, stamp }] : place ? [{ key: `g${id}`, ghost: place }] : []
        }),
      )
    }
    if (onlyDays) return chunk(days.map((stamp) => ({ key: `s${stamp.id}`, stamp })))
    if (specimen) return [{ kind: 'title' }, ...chunk(samples.map((place) => ({ key: `p${place.id}`, stamp: { id: place.id, place: place.id, event: null, name: place.name, category: place.category, town: place.townName, date: null, first: false } })))]
    if (status !== 'here' && !inked.length) return [{ kind: 'title' }, { kind: 'blank' }]
    if (!inked.length) return [{ kind: 'title' }, shown ? { kind: 'blank' } : { kind: 'start' }]
    const items: Item[] = inked.map((stamp) => ({ key: `s${stamp.id}`, stamp }))
    // The next one's place, kept free on one's own pass.
    if (!shown && player) items.push({ key: 'next', next: 'next' })
    return [{ kind: 'title' }, ...chunk(items)]
  }, [set, onlyDays, days, specimen, samples, status, inked, shown, player, places])

  const per = two ? 2 : 1
  const spreads = Math.max(1, Math.ceil(leaves.length / per))
  const here = Math.min(at, spreads - 1)
  const open = Array.from({ length: per }, (_, index) => leaves[here * per + index] ?? ({ kind: 'blank' } as Leaf))
  const turn = (to: number, how: 'next' | 'back') => {
    setAt(Math.max(0, Math.min(spreads - 1, to)))
    setTurned(how)
  }
  const pick = (key: string) => {
    setView(key)
    setAt(0)
    setTurned('next')
  }
  const onKey = (event: React.KeyboardEvent) => {
    if (event.target instanceof HTMLElement && event.target.closest('dialog')) return
    if (event.key === 'ArrowRight' && here < spreads - 1) turn(here + 1, 'next')
    else if (event.key === 'ArrowLeft' && here > 0) turn(here - 1, 'back')
  }
  const first = here * per + 1
  const pagesSaid = per === 2 ? `Pages ${first} and ${first + 1} of ${spreads * 2}` : `Page ${first} of ${spreads}`

  const title = (
    <TitlePage count={inked.length} first={inked[0]?.date ?? null} player={player} shown={Boolean(shown)} specimen={specimen} status={status} towns={new Set(inked.map(({ town }) => town).filter(Boolean)).size} />
  )
  const running = set ? `${set.name} · ${set.stamped.length} of ${set.places.length}` : onlyDays ? (shown ? 'Events · the days they were there' : 'Events · the days you were there') : specimen ? 'Specimens' : shown ? 'In the order they came' : 'In the order you came'

  return (
    <div>
      {shown || status !== 'here' || !pass ? null : <Showing player={pass.player} shown={pass.shown} />}
      {!shown && status === 'unreachable' ? (
        <p className="mb-4 rounded-2xl bg-white px-4 py-3 text-[15px] leading-relaxed" role="status">
          Azeegle can’t be reached just now, so your pass won’t open.{' '}
          <button className="font-semibold text-azeegle-sea underline underline-offset-4" onClick={() => void load(true)} type="button">
            Try again
          </button>
        </p>
      ) : null}
      {!shown && status === 'here' && pass && !pass.player ? (
        <p className="mb-4 rounded-2xl bg-white px-4 py-3 text-[15px] leading-relaxed">
          Your account has no confirmed player yet, so the map can’t tell which one in the game is you, and there’s nothing to stamp with. Your{' '}
          <Link className="font-semibold text-azeegle-sea underline underline-offset-4" href="/account" prefetch={false}>
            account page
          </Link>{' '}
          says how to get one confirmed. The pass will be here.
        </p>
      ) : null}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        {/* The sets: down the edge on a wide screen, along the top otherwise. In the page's order they come after the book. */}
        {(sets.length || days.length) && status === 'here' ? (
          <div aria-label="Sets" className="-mb-px flex gap-1 overflow-x-auto px-3 pt-1 lg:order-last lg:mb-0 lg:mt-10 lg:flex-col lg:overflow-visible lg:px-0 lg:pt-0" role="group">
            <Tab chosen={!set && !onlyDays} label={shown ? 'All stamps' : 'All my stamps'} onPick={() => pick('all')} />
            {days.length ? <Tab chosen={onlyDays} count={String(days.length)} label="Events" onPick={() => pick('events')} said={`Events: ${days.length} ${days.length === 1 ? 'stamp' : 'stamps'}`} star /> : null}
            {sets.map((one) => (
              <Tab chosen={view === one.key} count={`${one.stamped.length}/${one.places.length}`} done={one.stamped.length === one.places.length} ink={one.kind === 'town' ? inkOf(one.name) : undefined} key={one.key} label={one.name} onPick={() => pick(one.key)} said={`${one.name}: ${one.stamped.length} of ${one.places.length} stamped`} />
            ))}
          </div>
        ) : null}
        {/* The arrow keys turn the pages from anywhere in the book; the buttons under it do the same. */}
        <div onKeyDown={onKey}>
          <div aria-busy={status === 'asking'} className="az-book" style={{ '--pages': per } as CSSProperties}>
            {open.map((leaf, index) => (
              <Page key={`${view}-${here}-${index}`} number={leaf.kind === 'title' ? null : here * per + index + 1} running={leaf.kind === 'stamps' ? running : null} side={per === 1 ? 'only' : index === 0 ? 'left' : 'right'} turned={turned}>
                {leaf.kind === 'title' ? title : null}
                {leaf.kind === 'start' ? <StartPage places={places} player={player} /> : null}
                {leaf.kind === 'stamps'
                  ? leaf.items.map((item, slot) => <Slot item={item} key={item.key} onHold={setHeld} place={spot(slot, 'stamp' in item ? seedOf(item.stamp, item.stamp.date) : 'ghost' in item ? item.ghost.id : 0)} wide={!two} />)
                  : null}
              </Page>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <button aria-disabled={here === 0} className={TURN} onClick={() => here > 0 && turn(here - 1, 'back')} type="button">
              <span aria-hidden="true">←</span> Back
            </button>
            <p aria-live="polite" className="text-center text-[15px] tabular-nums">
              {pagesSaid}
              {set ? <span className="sr-only">, {set.name}</span> : null}
            </p>
            <button aria-disabled={here >= spreads - 1} className={TURN} onClick={() => here < spreads - 1 && turn(here + 1, 'next')} type="button">
              Turn <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </div>

      {!shown && status === 'here' && pass?.player && inked.length > 0 ? (
        <div className="mt-5 flex flex-wrap items-start justify-center gap-x-6 gap-y-4">
          <ToReview stamps={inked} />
          <Unstamped places={places} sets={sets} />
        </div>
      ) : null}
      <Held mine={!shown} onClose={() => setHeld(null)} stamp={held} />
    </div>
  )
}

const TURN =
  'inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-azeegle-sea bg-white px-4 font-azeegle text-[1.0625rem] font-medium text-azeegle-sea transition-colors hover:bg-azeegle-haze aria-disabled:cursor-default aria-disabled:border-transparent aria-disabled:bg-transparent aria-disabled:opacity-45'

/** A few of the map's places for a pass that's nobody's: one of each shape first, the same for everyone. */
function sampleOf(places: PassPlace[]): PassPlace[] {
  const order = places.filter(({ town }) => town !== null).sort((a, b) => hashOf(a.id) - hashOf(b.id))
  const seen = new Set<StampShape>()
  const firsts = order.filter((place) => !seen.has(shapeOf(place.category)) && seen.add(shapeOf(place.category)))
  return [...firsts, ...order.filter((place) => !firsts.includes(place))].slice(0, 11)
}

function Tab({ label, count, ink, star, chosen, done, said, onPick }: { label: string; count?: string; ink?: string; /** The events' mark, where a town has its ink. */ star?: boolean; chosen: boolean; done?: boolean; said?: string; onPick: () => void }) {
  return (
    <button aria-label={said} aria-pressed={chosen} className="az-tab shrink-0" onClick={onPick} style={{ '--tab-ink': ink } as CSSProperties} type="button">
      {ink ? <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ink }} /> : null}
      {star ? (
        <svg aria-hidden="true" className="h-3 w-3 shrink-0" fill={PAPER.mute} viewBox="0 0 24 24">
          <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z" />
        </svg>
      ) : null}
      <span>{label}</span>
      {count ? (
        <span className="font-typewriter text-[13px] font-bold tabular-nums" style={{ color: PAPER.mute }}>
          {count}
          {done ? <span aria-hidden="true"> ✓</span> : null}
        </span>
      ) : null}
    </button>
  )
}

function Page({ side, number, running, turned, children }: { side: 'left' | 'right' | 'only'; number: number | null; running: string | null; turned: 'next' | 'back' | null; children: ReactNode }) {
  return (
    <div className="az-page" data-side={side} data-turned={turned ?? undefined}>
      {running ? (
        <p className="absolute inset-x-0 top-[3.2%] text-center font-encode text-[10px] font-bold uppercase tracking-[0.2em] md:text-[11px]" style={{ color: PAPER.mute, fontStretch: '100%' }}>
          {running}
        </p>
      ) : null}
      {children}
      {number ? (
        <p aria-hidden="true" className={`absolute bottom-[2.6%] font-typewriter text-[11px] font-bold ${side === 'left' ? 'left-[6%]' : 'right-[6%]'}`} style={{ color: PAPER.mute }}>
          {number}
        </p>
      ) : null}
    </div>
  )
}

function Slot({ item, place, wide, onHold }: { item: Item; place: CSSProperties; wide: boolean; onHold: (stamp: Inked) => void }) {
  if ('next' in item) {
    return (
      <span className="az-slot text-center" style={{ ...place, width: '30%' }}>
        <svg aria-hidden="true" viewBox="0 0 100 100">
          <circle cx="50" cy="50" fill="none" r="46" stroke={PAPER.line} strokeDasharray="5 6" strokeWidth="2.5" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center px-2 text-[11px] font-semibold leading-tight md:text-xs" style={{ color: PAPER.mute }}>
          Room for the next one
        </span>
      </span>
    )
  }
  const of = 'stamp' in item ? item.stamp : item.ghost
  const width = `${WIDTHS[shapeOf(of.category)] + (wide ? 2 : 0)}%`
  if ('ghost' in item) {
    const { ghost } = item
    return (
      <Link aria-label={`${ghost.name}: not stamped yet. See it on Azeegle Maps`} className="az-slot" href={placeHref(ghost.id)} prefetch={false} style={{ ...place, width }}>
        <Stamp category={ghost.category} date={null} ghost hidden name={ghost.name} seed={ghost.id} town={ghost.townName} />
        <span className="absolute left-1/2 top-full mt-0.5 line-clamp-2 w-[125%] -translate-x-1/2 text-center text-[11px] font-semibold leading-tight [overflow-wrap:anywhere] md:text-xs" style={{ color: PAPER.mute }}>
          {ghost.name}
        </span>
      </Link>
    )
  }
  const { stamp } = item
  const made = stamp.review
  const label = `${stampLabel({ ...stamp, date: stamp.date })}${made?.stars ? `, you gave it ${made.stars} ${made.stars === 1 ? 'star' : 'stars'}` : made?.until ? ', review still to write' : ''}`
  // A specimen is nobody's, so there's nothing to hold up: it leads to its place.
  if (stamp.date === null) {
    return (
      <Link aria-label={`${label}. See it on Azeegle Maps`} className="az-slot" href={placeHref(stamp.id)} prefetch={false} style={{ ...place, width }}>
        <Stamp category={stamp.category} date={null} hidden name={stamp.name} seed={stamp.id} town={stamp.town} />
      </Link>
    )
  }
  return (
    <button aria-haspopup="dialog" aria-label={`${label}. Look at it`} className="az-slot" onClick={() => onHold(stamp)} style={{ ...place, width }} type="button">
      <Stamp category={stamp.category} date={stamp.date} hidden name={stamp.name} seed={seedOf(stamp, stamp.date)} town={stamp.town} />
      {made ? (
        // Pencilled under it, for the holder alone: the stars they gave, or that the review is still to write.
        <span aria-hidden="true" className="absolute left-1/2 top-full mt-0.5 w-max max-w-[150%] -translate-x-1/2 whitespace-nowrap font-typewriter text-[13px] font-bold leading-none md:text-[15px]" style={{ color: PAPER.mute }}>
          {made.stars ? (
            <>
              <span className="tracking-[0.08em]">{'★'.repeat(made.stars)}</span>
              <span className="tracking-[0.08em] opacity-45">{'★'.repeat(5 - made.stars)}</span>
            </>
          ) : (
            <span className="text-[11px] underline decoration-dotted underline-offset-2 md:text-xs">review by {shortDay(made.until!)}</span>
          )}
        </span>
      ) : null}
    </button>
  )
}

/** "5 Jan", in the reader's own time. */
const shortDay = (at: number): string => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
/** "Tuesday 5 January". */
const longDay = (at: number): string => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/** Half a sun over a line: Azeegle's, as on its name. */
function Rising({ className }: { className?: string }) {
  const rays = Array.from({ length: 9 }, (_, index) => {
    const angle = Math.PI + (Math.PI * (index + 0.5)) / 9
    const point = (r: number) => `${(100 + r * Math.cos(angle)).toFixed(1)} ${(70 + r * Math.sin(angle)).toFixed(1)}`
    return `M${point(40)}L${point(index % 2 ? 50 : 56)}`
  }).join('')
  return (
    <svg aria-hidden="true" className={className} fill="none" stroke={PAPER.line} strokeLinecap="round" viewBox="0 0 200 76">
      <path d="M70 70A30 30 0 0 1 130 70" strokeWidth="3" />
      <path d={rays} strokeWidth="3" />
      <path d="M14 70H186" strokeWidth="3" />
    </svg>
  )
}

function TitlePage({ player, count, towns, first, status, specimen, shown }: { player: string | null; count: number; towns: number; first: string | null; status: string; specimen: boolean; shown: boolean }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-between px-[9%] pb-[7%] pt-[11%] text-center">
      <div className="w-full">
        <p className="font-encode text-[11px] font-bold uppercase tracking-[0.3em]" style={{ color: PAPER.mute, fontStretch: '100%' }}>
          Azeegle Pass
        </p>
        {specimen ? (
          <>
            <p className="mt-[9%] font-azeegle text-[1.7rem] font-semibold leading-[1.05] md:text-[2.1rem]">This one could be yours.</p>
            <p className="mx-auto mt-3 max-w-[19rem] text-[15px] leading-relaxed">
              Every place on Azeegle Maps has a stamp of its own. Stand there in the game, press, and it’s in your pass with the day you came.
            </p>
            <p className="mt-5">
              <Link className="inline-flex min-h-12 items-center rounded-full bg-azeegle-sea px-6 font-azeegle text-lg font-medium text-white transition-colors hover:bg-azeegle-deep" href="/login?next=%2Fpass" prefetch={false}>
                Sign in to start yours
              </Link>
            </p>
            <p className="mt-3 text-[13px] leading-relaxed" style={{ color: PAPER.mute }}>
              Anyone with an account can have one, from Azania or abroad.
            </p>
          </>
        ) : status !== 'here' ? (
          <p className="mt-[14%] text-[15px]" style={{ color: PAPER.mute }}>
            {status === 'asking' ? 'Opening…' : 'It won’t open just now.'}
          </p>
        ) : (
          <>
            <p className="mt-[9%] text-[13px]" style={{ color: PAPER.mute }}>
              {shown ? 'The places stamped by' : 'This pass belongs to'}
            </p>
            <p className="mt-1 font-azeegle text-[1.9rem] font-semibold leading-[1.05] [overflow-wrap:anywhere] md:text-[2.4rem]">{player ?? 'nobody yet'}</p>
            <p className="mt-4 text-[15px] leading-relaxed">
              {count === 0 ? (shown ? 'Nothing stamped yet.' : 'No stamps yet. The first page is ready.') : `${count === 1 ? 'One stamp' : `${count.toLocaleString('en-GB')} stamps`}${towns > 1 ? `, in ${towns} towns` : ''}.`}
              {first ? (
                <>
                  <br />
                  <span style={{ color: PAPER.mute }}>The first in {spokenDate(first.slice(0, 7))}.</span>
                </>
              ) : null}
            </p>
          </>
        )}
      </div>
      <div className="w-full">
        <Rising className="mx-auto w-[44%]" />
        <p className="mt-3 text-[13px] leading-relaxed" style={{ color: PAPER.mute }}>
          {shown ? 'Shown by its holder, by the month and no closer.' : 'Stamped only when you press. A date, never a time.'}
        </p>
      </div>
    </div>
  )
}

/** The first page of a pass with nothing in it: how the first stamp is made, and a few places to make it at. */
function StartPage({ places, player }: { places: PassPlace[]; player: string | null }) {
  const starts = useMemo(() => {
    const liked = ['stargate', 'townhall', 'landmark', 'cafe', 'park', 'museum']
    const rank = (place: PassPlace) => (liked.indexOf(place.category) + 1 || liked.length + 1) * 1e10 + hashOf(place.id)
    const seen = new Set<string>()
    return places.filter(({ town }) => town !== null).sort((a, b) => rank(a) - rank(b)).filter((place) => !seen.has(place.category) && seen.add(place.category)).slice(0, 3)
  }, [places])
  return (
    <div className="absolute inset-0 flex flex-col px-[8%] pb-[6%] pt-[8%]">
      <p className="font-azeegle text-[1.45rem] font-semibold leading-[1.1] md:text-[1.7rem]">Nothing stamped yet. Good: the first one is the best one.</p>
      <ol className="mt-3 space-y-1.5 text-[14px] leading-snug md:text-[15px]">
        {['Go somewhere in the game. A café, a stargate, a town hall.', 'Open that place on Azeegle Maps.', 'Standing there, press Stamp my pass.'].map((step, index) => (
          <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-1.5" key={step}>
            <span aria-hidden="true" className="font-typewriter font-bold" style={{ color: PAPER.mute }}>
              {index + 1}.
            </span>
            {step}
          </li>
        ))}
      </ol>
      <div className="relative mx-auto my-auto w-[42%] py-2">
        <svg aria-hidden="true" className="block h-auto w-full -rotate-6" viewBox="0 0 100 100">
          <circle cx="50" cy="50" fill="none" r="46" stroke={PAPER.line} strokeDasharray="5 6" strokeWidth="2.5" />
          <circle cx="50" cy="50" fill="none" r="38" stroke={PAPER.line} strokeWidth="0.8" />
        </svg>
        <p className="absolute inset-0 flex -rotate-6 items-center justify-center px-[16%] text-center text-[13px] font-semibold leading-tight md:text-sm" style={{ color: PAPER.mute }}>
          Your first stamp goes here
        </p>
      </div>
      {player && starts.length ? (
        <div>
          <p className="font-encode text-[10px] font-bold uppercase tracking-[0.2em] md:text-[11px]" style={{ color: PAPER.mute, fontStretch: '100%' }}>
            Somewhere to start
          </p>
          <ul className="mt-1 grid grid-cols-3 gap-x-2">
            {starts.map((place) => (
              <li key={place.id}>
                <Link className="group block rounded-xl py-1 text-center" href={placeHref(place.id)} prefetch={false}>
                  <span className="flex aspect-[5/4] items-center justify-center">
                    <Stamp category={place.category} className="block max-h-full w-[80%] overflow-visible" date={null} ghost hidden level name={place.name} seed={place.id} town={place.townName} />
                  </span>
                  <span className="mt-1 line-clamp-2 block text-[11px] font-semibold leading-tight [overflow-wrap:anywhere] group-hover:underline md:text-xs">{place.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

/** A slip tucked under the book: the reviews they stayed a minute for and haven't written, the soonest to lapse first. */
function ToReview({ stamps }: { stamps: Inked[] }) {
  const open = stamps.filter(({ review, place }) => place !== null && review && !review.stars && review.until).sort((a, b) => a.review!.until! - b.review!.until!)
  if (!open.length) return null
  const [first] = open
  return (
    <p className="relative z-0 w-fit max-w-full rotate-1 rounded-md px-5 py-3 text-[15px] leading-snug shadow-[0_6px_14px_-8px_rgb(11_42_64/0.5)]" style={{ background: PAPER.page, color: PAPER.ink }}>
      <span className="font-encode text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: PAPER.mute, fontStretch: '100%' }}>
        Still to review
      </span>
      <br />
      <Link className="az-paper-link font-semibold" href={placeHref(first.place!)} prefetch={false}>
        {first.name}
      </Link>
      , until {longDay(first.review!.until!)}.{open.length > 1 ? ` And ${open.length - 1} more.` : ''}
    </p>
  )
}

/** A slip tucked under the book: one place they haven't been, from a set they've begun where there is one. */
function Unstamped({ places, sets }: { places: PassPlace[]; sets: StampSet[] }) {
  const pick = useMemo(() => {
    const begun = sets.filter((set) => set.stamped.length > 0 && set.stamped.length < set.places.length).sort((a, b) => b.stamped.length / b.places.length - a.stamped.length / a.places.length)
    const from = begun[0] ?? sets.find((set) => set.stamped.length < set.places.length)
    const id = from?.places.find((place) => !from.stamped.includes(place))
    const place = places.find((candidate) => candidate.id === id)
    return from && place ? { set: from, place, left: from.places.length - from.stamped.length } : null
  }, [places, sets])
  if (!pick) return null
  return (
    <p className="relative z-0 w-fit max-w-full -rotate-1 rounded-md px-5 py-3 text-[15px] leading-snug shadow-[0_6px_14px_-8px_rgb(11_42_64/0.5)]" style={{ background: PAPER.page, color: PAPER.ink }}>
      <span className="font-encode text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: PAPER.mute, fontStretch: '100%' }}>
        Still unstamped
      </span>
      <br />
      <Link className="az-paper-link font-semibold" href={placeHref(pick.place.id)} prefetch={false}>
        {pick.place.name}
      </Link>
      {pick.set.kind === 'town' ? `, in ${pick.set.name}` : ''}. {pick.set.stamped.length ? `${pick.left === 1 ? 'The last one' : `One of ${pick.left}`} to go ${pick.set.kind === 'town' ? 'there' : 'among the stargates'}.` : ''}
    </p>
  )
}

/** Who may see the pass: its holder's to say, with what showing does said before it's done. */
function Showing({ player, shown }: { player: string | null; shown: boolean }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const sure = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (asking) sure.current?.focus()
  }, [asking])
  const act = (to: 'show' | 'hide') => {
    setBusy(true)
    setWrong(null)
    change(to).then(
      () => {
        setBusy(false)
        setAsking(false)
      },
      (error: unknown) => {
        setBusy(false)
        setWrong(error instanceof PassError ? error.message : 'Something went wrong. Try again.')
      },
    )
  }
  const SEG = 'min-h-11 rounded-full px-4 text-[15px] font-semibold transition-colors aria-pressed:bg-azeegle-sea aria-pressed:text-white aria-[pressed=false]:hover:bg-azeegle-haze'
  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div aria-label="Who can see your pass" className="inline-flex rounded-full bg-white p-1" role="group">
          <button aria-pressed={!shown} className={SEG} disabled={busy} onClick={() => (shown ? act('hide') : setAsking(false))} type="button">
            Kept to myself
          </button>
          <button aria-pressed={shown} className={SEG} disabled={busy || !player} onClick={() => shown || setAsking(true)} type="button">
            Shown
          </button>
        </div>
        <p className="min-w-0 flex-1 basis-64 text-[15px] leading-snug">
          {shown && player ? (
            <>
              Anyone can see which places you’ve stamped, and in which month, at{' '}
              <Link className="font-semibold text-azeegle-sea underline underline-offset-4 [overflow-wrap:anywhere]" href={passHref(player)} prefetch={false}>
                {passHref(player)}
              </Link>
              . Never the day.
            </>
          ) : player ? (
            'Only you can see it.'
          ) : (
            'Only you can see it. A pass is shown under a player’s name, and yours has none yet.'
          )}
        </p>
      </div>
      {asking ? (
        <div className="mt-3 rounded-2xl bg-white px-4 py-4" role="group" aria-labelledby="show-sure">
          <p className="font-azeegle text-lg font-medium" id="show-sure">
            Show your pass?
          </p>
          <p className="mt-1 max-w-2xl text-[15px] leading-relaxed">
            Anyone will be able to see which places you’ve stamped and in which month, though never the day. If you’ve written reviews, someone might guess which are yours from where you’ve
            been. You can keep it to yourself again whenever you like.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="inline-flex min-h-11 items-center rounded-full bg-azeegle-sea px-5 font-azeegle text-[1.0625rem] font-medium text-white hover:bg-azeegle-deep disabled:opacity-60" disabled={busy} onClick={() => act('show')} ref={sure} type="button">
              {busy ? 'Showing…' : 'Show it'}
            </button>
            <button className="inline-flex min-h-11 items-center rounded-full border-2 border-azeegle-sea px-5 font-azeegle text-[1.0625rem] font-medium text-azeegle-sea hover:bg-azeegle-haze" disabled={busy} onClick={() => setAsking(false)} type="button">
              Keep it to myself
            </button>
          </div>
        </div>
      ) : null}
      {wrong ? (
        <p className="mt-2 text-[15px] font-semibold text-[#a3321c]" role="alert">
          {wrong}
        </p>
      ) : null}
    </div>
  )
}

/** A stamp held up to look at: what it's of, and, in one's own pass, the way to take it out. */
function Held({ stamp, mine, onClose }: { stamp: Inked | null; mine: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [last, setLast] = useState<Inked | null>(null)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  if (stamp && stamp !== last) {
    setLast(stamp)
    setRemoving(false)
    setWrong(null)
  }
  useEffect(() => {
    const box = dialog.current
    if (!box) return
    if (stamp && !box.open) box.showModal()
    else if (!stamp && box.open) box.close()
  }, [stamp])
  const one = stamp ?? last
  const remove = () => {
    if (!one) return
    setBusy(true)
    setWrong(null)
    change('remove', { stamp: one.id }).then(
      () => {
        setBusy(false)
        onClose()
      },
      (error: unknown) => {
        setBusy(false)
        setWrong(error instanceof PassError ? error.message : 'Something went wrong. Try again.')
      },
    )
  }
  const PRESS = 'inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-semibold'
  return (
    // Closing by Escape or the backdrop is the dialog's own; a click on the backdrop lands on the dialog itself.
    <dialog aria-labelledby="held-name" className="az-pass-dialog m-auto" onClick={(event) => event.target === dialog.current && !busy && onClose()} onClose={onClose} ref={dialog}>
      {one ? (
        <div className="px-6 pb-5 pt-7">
          <Stamp category={one.category} className="mx-auto block h-auto w-[78%] overflow-visible mix-blend-multiply" date={one.date} hidden name={one.name} seed={seedOf(one, one.date)} town={one.town} />
          <h2 className="mt-5 font-azeegle text-2xl font-semibold leading-tight [overflow-wrap:anywhere]" id="held-name">
            {one.name}
          </h2>
          <p className="mt-1 text-[15px] leading-relaxed">
            {kindLabel(one.category)}
            {one.town ? ` in ${one.town.replace(/_/g, ' ')}` : ', between towns'}.{' '}
            {one.category === 'event' ? (mine ? 'You were there' : 'They were there') : 'Stamped'} {one.date && one.date.length > 7 ? `on ${spokenDate(one.date)}` : one.date ? `in ${spokenDate(one.date)}` : ''}.
            {one.first ? (one.category === 'event' ? (mine ? ' You were the first to have its stamp.' : ' The first to have its stamp.') : mine ? ' You were the first ever to stamp here.' : ' The first ever stamped here.') : ''}
            {one.category === 'event' ? (one.event === null ? ' The event has since gone from the map; the stamp stays.' : '') : one.place === null ? ' The place has since gone from the map; the stamp stays.' : ''}
          </p>
          {mine && one.review && one.place !== null && !removing ? (
            <p className="mt-2 text-[15px] leading-relaxed">
              {one.review.stars ? (
                <>
                  You gave it <span aria-label={`${one.review.stars} out of 5 stars`} className="whitespace-nowrap tracking-[0.06em]" role="img">{'★'.repeat(one.review.stars)}<span className="opacity-35">{'★'.repeat(5 - one.review.stars)}</span></span>.{' '}
                  <Link className="font-semibold text-azeegle-sea underline underline-offset-4" href={placeHref(one.place)} prefetch={false}>
                    Change your review
                  </Link>
                </>
              ) : (
                <>
                  You stayed your minute, so you can review it until {longDay(one.review.until!)}.{' '}
                  <Link className="font-semibold text-azeegle-sea underline underline-offset-4" href={placeHref(one.place)} prefetch={false}>
                    Write the review
                  </Link>
                </>
              )}
            </p>
          ) : null}
          {removing ? (
            <div className="mt-4">
              <p className="text-[15px] font-semibold leading-relaxed" id="held-sure">
                {one.category === 'event' ? 'Take it out? It’s gone for good: the event’s stamp is only out while it’s on.' : 'Take it out? It’s gone for good, date and all. To have it again you’d go back and stand there.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button aria-describedby="held-sure" className={`${PRESS} bg-[#a3321c] text-white hover:bg-[#872814] disabled:opacity-60`} disabled={busy} onClick={remove} type="button">
                  {busy ? 'Taking it out…' : 'Take it out'}
                </button>
                <button autoFocus className={`${PRESS} border-2 border-current`} disabled={busy} onClick={() => setRemoving(false)} type="button">
                  Leave it in
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button autoFocus className={`${PRESS} bg-azeegle-sea text-white hover:bg-azeegle-deep`} onClick={onClose} type="button">
                Put it back
              </button>
              {one.place !== null ? (
                <Link className={`${PRESS} border-2 border-current`} href={placeHref(one.place)} prefetch={false}>
                  See the place
                </Link>
              ) : one.event !== null ? (
                <Link className={`${PRESS} border-2 border-current`} href={eventHref(one.event)} prefetch={false}>
                  See the event
                </Link>
              ) : null}
              {mine ? (
                <button className={`${PRESS} ml-auto text-[#a3321c] underline decoration-dotted underline-offset-4 hover:decoration-solid`} onClick={() => setRemoving(true)} type="button">
                  Take it out…
                </button>
              ) : null}
            </div>
          )}
          {wrong ? (
            <p className="mt-3 text-[15px] font-semibold text-[#a3321c]" role="alert">
              {wrong}
            </p>
          ) : null}
        </div>
      ) : null}
    </dialog>
  )
}
