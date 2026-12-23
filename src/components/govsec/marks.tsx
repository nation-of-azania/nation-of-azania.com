'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { Basis, NationFile, Report, SessionCount, Sure } from '@/govsec/report'
import { BedrockMark } from '@/components/site/BedrockMark'
import { minecraftHeadUrl } from '@/components/site/format'
import { spoken } from '@/maps/data'
import { isBedrockName } from '@/maps/players'
import { STANCES, type Stance } from '@/maps/registry'

import { StanceSwatch } from '../maps/ui/Diplomacy'
import { monogramOf } from '../maps/ui/Head'
import { count, hashOf, hourWords, peakOf, spanWords, SURE_WORDS, type Subject } from './words'

/**
 * The marks GovSec's figures are said with, on /govsec and in the map's
 * panels alike. Written in the map's tokens (sand, ink, sea), which the map
 * turns for its dark appearance and ./govsec.css sets in Azeegle's own
 * colours on /govsec; so each piece is dressed by where it stands.
 *
 * A finding with little behind it looks it: its bars are hollow and dashed,
 * its words quieter. An hour with no reading is hatched, never an empty bar.
 */

/** Where a name leads: on /govsec to its file there; on the map to the town's or nation's page, or the player's file in the panel. `has`: whether there's anything there to lead to; a name without is only said. */
export type Way = { href: (subject: Subject) => string; has?: (subject: Subject) => boolean; open?: (subject: Subject) => void }
const WayContext = createContext<Way>({ href: (subject) => `/govsec#${hashOf(subject)}` })
export const Ways = WayContext.Provider

export const LINK = 'text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500'

/** A player's name as it is, a town's or a nation's as it's said. */
export const nameOf = ({ kind, name }: Subject) => (kind === 'player' ? name : spoken(name))

/** A name that opens its file; a Bedrock player's with their mark. */
export function Named({ kind, name, className, children }: Subject & { className?: string; children?: ReactNode }) {
  const way = useContext(WayContext)
  const subject = { kind, name }
  const words = (
    <>
      {children ?? nameOf(subject)}
      {!children && kind === 'player' && isBedrockName(name) ? <BedrockMark /> : null}
    </>
  )
  if (way.has && !way.has(subject)) return <span className={cn('break-words [overflow-wrap:anywhere]', className)}>{words}</span>
  return (
    <a
      className={cn(LINK, 'break-words [overflow-wrap:anywhere]', className)}
      href={way.href(subject)}
      onClick={
        way.open && kind === 'player'
          ? (event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              way.open!(subject)
            }
          : undefined
      }
    >
      {words}
    </a>
  )
}

/** A player's head, over their monogram until it comes, as the map draws it (maps/ui/Head.tsx), whose styles /govsec doesn't load. */
export function Face({ name, px = 24 }: { name: string; px?: number }) {
  const { letter, ink } = monogramOf(name)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <span aria-hidden="true" className="gs-face" style={{ background: ink, width: px, height: px, fontSize: Math.round(px / 2) }}>
      {letter}
      {isBedrockName(name) || failed ? null : (
        // eslint-disable-next-line @next/next/no-img-element -- the skin service's head, kept crisp
        <img alt="" data-loaded={loaded ? '' : undefined} decoding="async" height={px} loading="lazy" onError={() => setFailed(true)} onLoad={() => setLoaded(true)} referrerPolicy="no-referrer" src={minecraftHeadUrl(name, px * 2)} width={px} />
      )}
    </span>
  )
}

export function StanceTag({ stance }: { stance: Stance | null }) {
  if (!stance) return null
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-ink-700">
      <StanceSwatch stance={stance} />
      {STANCES[stance].label}
    </span>
  )
}

/** One of Azania's own, among others or at the head of its own part: only a director meets it. */
export const OursTag = ({ children = 'Azania', className }: { children?: ReactNode; className?: string }) => <span className={cn('gs-ours-tag', className)}>{children}</span>

/** How sure, and what it rests on: three dots, the word, the count. `was`, for a player's own: what they were in so many readings, online or on the map; `said`, for what doesn't rest on readings. */
export function SureMark({ sure, readings, days, was, said, className }: Basis & { was?: 'online' | 'on the map'; said?: string; className?: string }) {
  const lit = { low: 1, fair: 2, good: 3 }[sure]
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-500', className)}>
      <svg aria-hidden="true" className="h-2 w-[26px] shrink-0 text-ink-700" viewBox="0 0 26 8">
        {[0, 1, 2].map((dot) => (
          <circle cx={4 + dot * 9} cy={4} fill={dot < lit ? 'currentColor' : 'none'} key={dot} r={3} stroke="currentColor" strokeWidth={1} />
        ))}
      </svg>
      <span className={cn('font-semibold', sure === 'low' ? 'italic' : 'text-ink-700')}>{SURE_WORDS[sure]}</span>
      <span>
        {said ?? `${was ? `${was} in ` : ''}${count(readings, 'reading')} over ${count(days, 'day')}`}
      </span>
    </span>
  )
}

/** A round figure at or over the most there is, for the top of the strip. */
export const topOf = (most: number, share: boolean) => (share ? ([0.1, 0.25, 0.5, 1].find((top) => most <= top) ?? 1) : ([1, 2, 5, 10, 20, 50, 100].find((top) => most <= top) ?? Math.ceil(most)))

/**
 * The day in twenty-four hours, UTC: a player's as the share of readings
 * they were online in, a town's or a nation's as how many of its people
 * were, a gathering's as in how many readings it was seen. Hovered, an
 * hour says its own figure under the strip.
 */
export function HourStrip({ hours, sure, unit, now, children }: { hours: (number | null)[]; sure: Sure; unit: 'share' | 'people' | 'times'; now: number; children?: ReactNode }) {
  const [over, setOver] = useState<number | null>(null)
  const share = unit === 'share'
  const most = Math.max(0, ...hours.map((value) => value ?? 0))
  const top = topOf(most, share)
  const figure = (value: number) => (share ? `${Math.round(value * 100)}%` : value.toLocaleString('en-GB', { maximumFractionDigits: 1 }))
  const say = (hour: number) => {
    const value = hours[hour]
    const at = `${hourWords(hour)} to ${hourWords(hour + 1)}`
    if (value === null || value === undefined) return `${at}: no reading`
    if (unit === 'times') return `${at}: ${count(value, 'reading')}`
    return share ? `${at}: online in ${figure(value)} of readings` : `${at}: ${figure(value)} online, on average`
  }
  const unread = hours.flatMap((value, hour) => (value === null ? [hour] : []))
  const peak = peakOf(hours)
  const here = new Date(now).getUTCHours()
  const words = [
    peak ? `Most from ${spanWords(peak)} UTC, up to ${share ? `${figure(most)} of readings` : unit === 'times' ? count(most, 'reading') : figure(most)}.` : 'Not online at any hour.',
    unread.length ? `No reading at ${listedHours(unread)}.` : null,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <figure className="gs-strip" data-sure={sure}>
      <div aria-label={`By the hour, UTC. ${words}`} className="gs-strip-hours" onPointerLeave={(event) => event.pointerType === 'mouse' && setOver(null)} role="img">
        <span aria-hidden="true" className="gs-strip-top">
          {figure(top)}
        </span>
        {hours.map((value, hour) => (
          <span className="gs-hour" data-now={hour === here ? '' : undefined} data-over={hour === over ? '' : undefined} data-unread={value === null ? '' : undefined} key={hour} onPointerDown={() => setOver(hour)} onPointerEnter={() => setOver(hour)}>
            {value ? <i style={{ height: `${Math.max(6, (value / top) * 100)}%` }} /> : null}
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="gs-strip-axis">
        {[0, 6, 12, 18].map((hour) => (
          <span key={hour} style={{ gridColumnStart: hour + 1 }}>
            {hourWords(hour)}
          </span>
        ))}
      </div>
      <figcaption className="mt-1 min-h-[2.4em] text-[13px] leading-snug text-ink-500">
        {over !== null ? (
          <span aria-hidden="true" className="text-ink-900">
            {say(over)}
          </span>
        ) : (
          <>
            {children}
            {unread.length ? (
              <span className="whitespace-nowrap">
                {' '}
                <span aria-hidden="true" className="gs-hatch mr-1 inline-block h-2.5 w-2.5 align-[-1px]" />
                No reading.
              </span>
            ) : null}
          </>
        )}
      </figcaption>
    </figure>
  )
}

const listedHours = (hours: number[]) => (hours.length > 6 ? `${hours.length} of the hours` : hours.map(hourWords).join(', '))

/** How many usually, and at most, on one line: solid to the average, hollow on to the most. */
export function SessionBar({ session, top }: { session: SessionCount; top: number }) {
  const width = (value: number) => `${Math.min(100, (value / Math.max(1, top)) * 100)}%`
  return (
    <span aria-hidden="true" className="gs-session" data-sure={session.sure}>
      <span style={{ width: width(session.most) }} />
      <i style={{ width: width(session.average) }} />
    </span>
  )
}

export const sessionWords = ({ average, most }: Pick<SessionCount, 'average' | 'most'>) =>
  most ? `${average ? average.toLocaleString('en-GB', { maximumFractionDigits: 1 }) : 'under 0.1'} usually, ${most} at most` : 'nobody on'

/** One nation's (or lone town's) three sessions, by the server's clock. */
export function Sessions({ sessions, next }: { sessions: SessionCount[]; next: number }) {
  if (!sessions.length) return <p className="text-[15px] text-ink-500">No battle session has been read yet.</p>
  const top = Math.max(...sessions.map((session) => session.most))
  const { sure, readings, days } = sessions[0]
  return (
    <div>
      <ul className="space-y-2">
        {sessions.map((session) => (
          <li key={session.hour}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
              <span className={session.hour === next ? 'font-semibold text-ink-900' : 'text-ink-700'}>
                {hourWords(session.hour)}
                {session.hour === next ? ', the next one' : ''}
              </span>
              <span className="text-ink-700 tabular-nums">{sessionWords(session)}</span>
            </span>
            <SessionBar session={session} top={top} />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-ink-500">Server time.</p>
      <SureMark className="mt-0.5" days={days} readings={readings} sure={sure} />
    </div>
  )
}

/** The nations abroad by who turns up at one session, the strongest first; those nobody of was online at are only counted. */
export function strengthAt(report: Report, hour: number): { rows: { nation: NationFile; session: SessionCount }[]; absent: number } {
  const all = report.nations.filter((nation) => !nation.ours).flatMap((nation) => {
    const session = nation.sessions.find((one) => one.hour === hour)
    return session ? [{ nation, session }] : []
  })
  const rows = all.filter(({ session }) => session.most > 0).sort((a, b) => b.session.average - a.session.average || b.session.most - a.session.most || a.nation.name.localeCompare(b.nation.name))
  return { rows, absent: all.length - rows.length }
}
