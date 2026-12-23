'use client'

import './walk.css'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { reachSpot, startWalk, walkNow } from '@/app/(frontend)/join/actions'
import { cn } from '@/blocks/components/shared'
import { useHydrated } from '@/components/maps/hooks'
import type { Point } from '@/maps/geo'
import { LIVE_PLAYERS_EVERY_MS } from '@/maps/players'
import { compassFrom } from '@/maps/spawn'
import { onSpot, PROOF_MS, WALK_MS, WALK_NEAR, type Walk as WalkState, type WalkAnswer, type WalkPurpose } from '@/maps/walk'

import { CheckMark } from '../FormControls'
import { PickPlayer, type Edition } from './PickPlayer'
import { useFeed } from './useFeed'
import { WalkMap } from './WalkMap'

/**
 * Proving which player you are by walking there (src/lib/walk.ts): pick
 * yourself from who is online, walk to a spot near you, then to a second.
 * One component for a new account, a name added to one, and a forgotten
 * password; what comes after the walk is the caller's (`children`).
 *
 * It's read at a glance from a phone beside the game, or found again on
 * coming back from the game's window, so the distance and the way are the
 * biggest things on it, the screen is kept awake, and it picks up where the
 * walk stands after a reload. The page watches the feed; the server is
 * asked only once the feed has them on the spot.
 */

type Kept = {
  walk: WalkState
  /** When it runs out, by this device's own clock, which may be minutes off the server's. */
  ends: number
}

type Props = {
  purpose: WalkPurpose
  code?: string
  only?: Edition
  not?: string[]
  /** Said above the list of players. */
  intro?: ReactNode
  /** After the walk; `again` drops the proof and goes back to the start, saying why. */
  children: (walk: WalkState, again: (why?: string) => void) => ReactNode
}

const LOST = 'We couldn’t reach the site. Check your connection and try again.'

/** Told apart by purpose, so that a walk to add a name isn't picked up by the reset page. */
const keyOf = ({ purpose, code, only }: Props) => `walk:${purpose}:${code ?? only ?? ''}`

function readKept(key: string): Kept | null {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(key) ?? 'null') as Kept | null
    return kept?.walk?.token && kept.ends > Date.now() ? kept : null
  } catch {
    return null
  }
}

function writeKept(key: string, kept: Kept | null) {
  try {
    if (kept) window.sessionStorage.setItem(key, JSON.stringify(kept))
    else window.sessionStorage.removeItem(key)
  } catch {
    // Private windows may refuse: a reload then starts again, no worse.
  }
}

/** For a caller done with its walk: nothing is left to pick up. */
export const forgetWalk = (purpose: WalkPurpose, part = '') => writeKept(`walk:${purpose}:${part}`, null)

/** Whether one is kept to pick up, so that what holds it can open again after a reload. In the browser alone. */
export const walkUnderWay = (purpose: WalkPurpose, part = ''): boolean => readKept(`walk:${purpose}:${part}`) !== null

export function Walk(props: Props) {
  // What's kept is the browser's to know, so the first paint only holds the place.
  return useHydrated() ? <Walking {...props} /> : <div aria-hidden="true" className="min-h-[26rem]" />
}

function Walking(props: Props) {
  const { purpose, code, only, not, intro, children } = props
  const key = keyOf(props)
  const [kept, setKept] = useState<Kept | null>(() => readKept(key))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cheer, setCheer] = useState(false)
  const [moved, setMoved] = useState(false)

  const keep = useCallback(
    (next: Kept | null) => {
      writeKept(key, next)
      setKept(next)
    },
    [key],
  )
  const again = useCallback(
    (why?: string) => {
      setMoved(true)
      setCheer(false)
      setError(why ?? null)
      keep(null)
    },
    [keep],
  )
  /** What the server says of the walk under way. */
  const answered = useCallback(
    (answer: WalkAnswer, before: Kept): string | null => {
      if (!answer.ok) {
        if (answer.over) again(answer.message)
        return answer.message
      }
      const { walk } = answer
      if (walk.reached > before.walk.reached) {
        setMoved(true)
        setCheer(true)
        navigator.vibrate?.(walk.spot ? 180 : [120, 80, 240])
      }
      keep({ walk, ends: walk.spot || !before.walk.spot ? before.ends : Date.now() + PROOF_MS })
      return null
    },
    [again, keep],
  )

  // A walk picked up after a reload may have gone on without us.
  const resumed = useRef(kept)
  useEffect(() => {
    const before = resumed.current
    resumed.current = null
    if (before) walkNow(before.walk.token).then((answer) => answered(answer, before), () => {})
  }, [answered])

  async function start(player: string) {
    setPending(true)
    setError(null)
    try {
      const answer = await startWalk({ purpose, player, code })
      if (answer.ok) {
        setMoved(true)
        setCheer(false)
        keep({ walk: answer.walk, ends: Date.now() + WALK_MS })
      } else {
        // Another walk was asked for and refused: the old one still stands, if there was one.
        setError(answer.message)
      }
    } catch {
      setError(LOST)
    } finally {
      setPending(false)
    }
  }

  if (!kept) {
    return (
      <Step focus={moved} title="Which player are you?">
        {intro}
        <div className="mt-5">
          <PickPlayer error={error} not={not} only={only} onStart={start} pending={pending} />
        </div>
      </Step>
    )
  }

  const { walk, ends } = kept
  if (walk.spot) {
    return (
      <OnTheWay
        key={walk.token}
        cheer={cheer}
        ends={ends}
        error={error}
        focus={moved}
        onAnswer={(answer) => answered(answer, kept)}
        onAnother={() => start(walk.player)}
        onCheered={() => setCheer(false)}
        onOver={again}
        pending={pending}
        spot={walk.spot}
        walk={walk}
      />
    )
  }

  return (
    <>
      <Proved focus={moved} player={walk.player} />
      {children(walk, again)}
    </>
  )
}

/** A step's heading, which takes the focus when the step before it went away under it. */
function Step({ title, focus, className, children }: { title: string; focus: boolean; className?: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) heading.current?.focus()
  }, [focus])
  return (
    <section className={className}>
      <h2 className="font-display text-2xl text-sea-950 outline-none" ref={heading} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  )
}

type OnTheWayProps = {
  walk: WalkState
  spot: Point
  ends: number
  focus: boolean
  cheer: boolean
  error: string | null
  pending: boolean
  onAnswer: (answer: WalkAnswer) => string | null
  onAnother: () => void
  onCheered: () => void
  onOver: (why: string) => void
}

type Track = { reading: number; at: Point | null; trail: Point[]; missed: number }

/** Two readings without them is once more than chance. */
const MISSED = 2
const CHEER_MS = 2600

function OnTheWay({ walk, spot, ends, focus, cheer, error, pending, onAnswer, onAnother, onCheered, onOver }: OnTheWayProps) {
  const feed = useFeed(LIVE_PLAYERS_EVERY_MS)
  const [track, setTrack] = useState<Track>({ reading: 0, at: null, trail: [], missed: 0 })
  const [looking, setLooking] = useState(false)
  const [nearly, setNearly] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  // Each reading, once: where they are, or that it missed them.
  if (feed.reading !== track.reading) {
    const seen = feed.players.find(({ name }) => name === walk.player)
    const at: Point | null = seen ? [Math.floor(seen.x), Math.floor(seen.z)] : null
    const last = track.trail.at(-1)
    setTrack({
      reading: feed.reading,
      at: at ?? track.at,
      trail: at && (!last || last.join() !== at.join()) ? [...track.trail, at].slice(-120) : track.trail,
      missed: at || feed.status !== 'live' ? 0 : track.missed + 1,
    })
  }

  const { at } = track
  const lost = feed.status === 'live' && track.missed >= MISSED
  const down = feed.status === 'down'
  const away = at ? Math.hypot(at[0] - spot[0], at[1] - spot[1]) : null
  const there = at !== null && track.missed === 0 && feed.status === 'live' && onSpot({ x: at[0], z: at[1] }, spot)

  // On the spot by the feed: the server looks for itself. Once an arrival, then again only at a calm pace.
  const tries = useRef({ asking: false, count: 0, notBefore: 0 })
  const answer = useRef(onAnswer)
  useEffect(() => {
    answer.current = onAnswer
  })
  useEffect(() => {
    const trying = tries.current
    if (!there) {
      trying.count = 0
      return
    }
    if (trying.asking || Date.now() < trying.notBefore) return
    trying.asking = true
    const look = async () => {
      setLooking(true)
      try {
        setNearly(answer.current(await reachSpot(walk.token)))
      } catch {
        // The answer may have been lost on the way back, and the spot be behind us.
        const now = await walkNow(walk.token).catch(() => null)
        setNearly(now ? answer.current(now) : LOST)
      } finally {
        trying.asking = false
        trying.count += 1
        trying.notBefore = Date.now() + Math.min(20_000, 4000 * trying.count)
        setLooking(false)
      }
    }
    void look()
  }, [there, track.reading, walk.token])

  // To the top of the screen, whatever stood above it: the phone is beside the game now.
  useEffect(() => {
    if (!focus) return
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest('section')?.scrollIntoView({ block: 'start' })
  }, [focus])
  useEffect(() => {
    if (!cheer) return
    const timer = window.setTimeout(onCheered, CHEER_MS)
    return () => window.clearTimeout(timer)
  }, [cheer, onCheered])
  useAwake()

  const way = at ? compassFrom(at, spot) : null
  const blocks = away === null ? null : Math.max(1, Math.round(away))
  const bearing = at ? (Math.atan2(spot[0] - at[0], at[1] - spot[1]) * 180) / Math.PI : 0
  const still = looking || there
  const [x, z] = spot

  const headline = still
    ? 'Stand still…'
    : down
      ? 'The map isn’t answering'
      : lost
        ? `We’ve lost sight of ${walk.player}`
        : blocks === null
          ? 'Looking for you…'
          : `${blocks} ${blocks === 1 ? 'block' : 'blocks'} ${way ?? ''}`
  const under = still
    ? 'You’re on the spot. We’re checking with the map, which takes a few seconds.'
    : down
      ? 'We’ll keep trying. You can walk on to the spot meanwhile.'
      : lost
        ? 'Stay in the main world and don’t be invisible. We’ll pick you up again.'
        : (nearly ?? 'Your head moves on the map as you walk.')
  // Said aloud only as things change, not with every step.
  const said = still
    ? 'You’re on the spot. Stand still.'
    : down || lost
      ? headline
      : away !== null && away <= 16
        ? 'Getting close.'
        : `Spot ${walk.reached + 1} of 2: walk to X ${x}, Z ${z}.`

  return (
    <section aria-labelledby="walk-heading" className="bg-sea-950 text-sand-50">
      <header className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
        <h2 className="flex min-w-0 items-center gap-3 text-[15px] font-semibold outline-none" id="walk-heading" ref={heading} tabIndex={-1}>
          <span aria-hidden="true" className="flex gap-1.5">
            {[0, 1].map((n) => (
              <span
                key={n}
                className={cn(
                  'flex size-5 items-center justify-center border',
                  n < walk.reached
                    ? 'border-saffron-400 bg-saffron-400 text-sea-950'
                    : n === walk.reached
                      ? 'border-saffron-400'
                      : 'border-sea-600',
                )}
              >
                {n < walk.reached ? <CheckMark className="size-3" /> : null}
              </span>
            ))}
          </span>
          <span>Spot {walk.reached + 1} of 2</span>
        </h2>
        <Countdown ends={ends} onOver={onOver} />
      </header>

      <div className="relative h-[min(44svh,24rem)] min-h-60 sm:h-96">
        <WalkMap at={at} lost={lost || down} player={walk.player} spot={spot} still={still} trail={track.trail} />
        {cheer ? (
          <div className="absolute inset-0 flex items-center justify-center bg-sea-950/55">
            <Blocks />
            <p className="walk-cheer relative bg-saffron-400 px-6 py-4 text-center font-display text-3xl text-sea-950">
              That’s one!
              <span className="mt-1 block font-sans text-sm font-semibold">One more spot to go.</span>
            </p>
          </div>
        ) : null}
      </div>

      <div className={cn('relative transition-colors duration-300', still ? 'bg-saffron-400 text-sea-950' : 'bg-sea-900')}>
        {still ? <span aria-hidden="true" className="walk-looking absolute inset-x-0 top-0 h-1.5 bg-sea-950" /> : null}
        <div className="flex min-h-28 items-center gap-4 px-4 py-4 sm:px-5">
          <span
            aria-hidden="true"
            className={cn('flex size-14 shrink-0 items-center justify-center sm:size-16', still ? 'bg-sea-950 text-saffron-400' : 'bg-saffron-400 text-sea-950', !still && (lost || down || !way) && 'opacity-40')}
          >
            {still ? (
              <svg className="size-8" fill="currentColor" viewBox="0 0 16 16">
                <path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" />
              </svg>
            ) : (
              <svg className="walk-arrow size-9" fill="currentColor" style={{ transform: `rotate(${bearing}deg)` }} viewBox="0 0 16 16">
                <path d="M8 1l6 7h-3.6v7H5.6V8H2z" />
              </svg>
            )}
          </span>
          <div className="min-w-0">
            <p className="font-display text-[1.75rem] leading-tight [overflow-wrap:anywhere] sm:text-4xl">{headline}</p>
            <p className={cn('mt-1 text-sm leading-snug', still ? 'text-sea-950' : 'text-sea-100')}>{under}</p>
          </div>
        </div>
      </div>

      <div className="px-4 pb-5 pt-4 sm:px-5">
        <dl className="grid grid-cols-2 gap-px bg-sea-800 text-center">
          <Coordinate axis="X" goal={x} now={at?.[0]} />
          <Coordinate axis="Z" goal={z} now={at?.[1]} />
        </dl>
        <p className="mt-3 text-[13px] leading-relaxed text-sea-100">
          North is up. On Java, F3 shows your X and Z; on Bedrock, follow your head on the map. Within {WALK_NEAR} blocks counts, at any height.
        </p>
        <div role="alert">{error ? <p className="mt-3 border border-saffron-400/60 px-3.5 py-2.5 text-sm text-saffron-200">{error}</p> : null}</div>
        <details className="mt-3 text-sm text-sea-100">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold text-saffron-300 underline decoration-saffron-300/40 underline-offset-[3px]">
            Can’t get there?
          </summary>
          <p className="leading-relaxed">
            If the spot is in a wall, out at sea or down a cliff, standing above or below it is fine. If there’s no way at all, take a new walk. You have a few a day.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              aria-disabled={pending || undefined}
              className="inline-flex min-h-11 items-center bg-sand-50 px-4 text-sm font-semibold text-sea-950 hover:bg-saffron-200 aria-disabled:cursor-wait aria-disabled:opacity-70"
              onClick={() => (pending ? undefined : onAnother())}
              type="button"
            >
              {pending ? 'Choosing a spot…' : 'New walk'}
            </button>
            <button className="inline-flex min-h-11 items-center border border-sea-600 px-4 text-sm font-semibold hover:border-sand-50" onClick={() => onOver('')} type="button">
              I’m another player
            </button>
          </div>
        </details>
      </div>

      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      <p aria-live="assertive" className="sr-only">
        {cheer ? 'You reached the first spot. One more to go.' : ''}
      </p>
    </section>
  )
}

function Coordinate({ axis, goal, now }: { axis: string; goal: number; now?: number }) {
  return (
    <div className="bg-sea-950 px-2 py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.16em] text-saffron-300">Walk to {axis}</dt>
      <dd className="text-[1.625rem] font-semibold leading-tight tabular-nums">
        {goal}
        <span className="block text-[13px] font-normal text-sea-100">{now === undefined ? 'you: …' : `you: ${now}`}</span>
      </dd>
    </div>
  )
}

/** The time left; read out only as it runs short. */
function Countdown({ ends, onOver }: { ends: number; onOver: (why: string) => void }) {
  const [left, setLeft] = useState(() => ends - Date.now())
  const over = useRef(onOver)
  useEffect(() => {
    over.current = onOver
  })
  useEffect(() => {
    const tick = () => {
      const now = ends - Date.now()
      setLeft(now)
      if (now <= 0) over.current('Time’s up for that walk. Pick yourself again for a new one.')
    }
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [ends])
  const seconds = Math.max(0, Math.ceil(left / 1000))
  const short = seconds <= 60
  return (
    <p className={cn('shrink-0 text-lg font-semibold tabular-nums', short ? 'bg-saffron-400 px-2 text-sea-950' : 'text-sand-50')}>
      <span className="sr-only">Time left: </span>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      <span aria-live="polite" className="sr-only">
        {short ? 'Less than a minute left.' : ''}
      </span>
    </p>
  )
}

function Proved({ player, focus }: { player: string; focus: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) heading.current?.focus()
  }, [focus])
  return (
    <div className="relative bg-saffron-400 px-5 py-6 text-center text-sea-950">
      {focus ? <Blocks /> : null}
      <div className={cn('relative', focus && 'walk-cheer')}>
        <CheckMark className="mx-auto size-9" />
        <h2 className="mt-1 font-display text-3xl outline-none [overflow-wrap:anywhere]" ref={heading} tabIndex={-1}>
          It’s you, {player}!
        </h2>
        <p className="mt-1 text-sm">Both spots reached. You can stop walking now.</p>
      </div>
    </div>
  )
}

const COLOURS = ['var(--color-flag-red)', 'var(--color-flag-yellow)', 'var(--color-flag-orange)', 'var(--color-sand-50)']

/** The celebration: blocks flying off in every direction. Fixed, not random, so it's the same drawn twice. */
function Blocks() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 26 }, (_, n) => {
        const angle = n * 2.4
        const far = 90 + ((n * 47) % 130)
        const style = {
          '--dx': `${Math.round(Math.cos(angle) * far)}px`,
          '--dy': `${Math.round(Math.sin(angle) * far * 0.75)}px`,
          '--turn': `${(n % 2 ? 1 : -1) * (90 + ((n * 31) % 180))}deg`,
          '--late': `${(n % 5) * 40}ms`,
          width: 8 + (n % 4) * 4,
          height: 8 + (n % 4) * 4,
          background: COLOURS[n % COLOURS.length],
        } as CSSProperties
        return <span key={n} className="walk-block" style={style} />
      })}
    </span>
  )
}

/** Keeps a phone beside the game from going dark while it's being looked at. Where that can't be asked, nothing is lost. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let over = false
    const hold = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      try {
        const held = await navigator.wakeLock.request('screen')
        if (over) void held.release()
        else lock = held
      } catch {
        // A low battery, or a browser that won't.
      }
    }
    void hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      over = true
      document.removeEventListener('visibilitychange', hold)
      void lock?.release().catch(() => {})
    }
  }, [])
}
