'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'

import { legOf, unpackTrail, type Leg, type Stop } from '@/govsec/company'
import type { PlayerFile, Report } from '@/govsec/report'

import { createStore, useStore, type Store } from '../maps/hooks'
import { dateShort, dateWords } from './figures'
import { legWords, nearWords, stayWords } from './places'
import { Face } from './marks'
import { Sketch } from './Sketch'
import { count, timeWords } from './words'

/**
 * Where a player has been these three days, one place seen at after the
 * other: a line of time to step through, drag along or play, and, on
 * /govsec, a sketch that goes with it (on the map the layer does, ./ways.tsx).
 *
 * It goes from sighting to sighting and never between them: a line joins
 * two places straight, since the way between is anyone's guess, and where
 * nobody looked there's no line at all.
 */

/** Which stop is looked at; null for the last. */
export type Cursor = Store<number | null>

/** Playing stands this long at each stop. */
const PACE_MS = 1100

export type Trodden = { stops: Stop[]; legs: Leg[] }
/** `legs[i]` leads to stop `i`; the first has none before it. */
export function useTrail(player: PlayerFile): Trodden | null {
  return useMemo(() => {
    if (!player.trail) return null
    const stops = unpackTrail(player.trail)
    return stops.length < 2 ? null : { stops, legs: stops.map((stop, i) => (i ? legOf(stops[i - 1], stop) : 'gap')) }
  }, [player])
}

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const sayDay = (stop: Stop) => dateWords(dayOf(stop.from))
const sayStop = (report: Report, stop: Stop) => `${sayDay(stop)}, ${stayWords(stop)} UTC${stop.to > stop.from ? '' : ', seen once'}: ${nearWords(report, stop.at) ?? 'open country'}`

/** The line of time and its controls. Time runs to scale but for the hatched parts, when nobody saw them, which are cut short. */
export function TrailTrack({ trail: { stops, legs }, report, cursor, small }: { trail: Trodden; report: Report; cursor: Cursor; small?: boolean }) {
  const chosen = useStore(cursor)
  const last = stops.length - 1
  const at = Math.min(chosen ?? last, last)
  const [playing, setPlaying] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const go = (to: number) => {
    setPlaying(false)
    cursor.set(Math.max(0, Math.min(last, to)))
  }
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (at >= last) setPlaying(false)
      else cursor.set(at + 1)
    }, PACE_MS)
    return () => window.clearTimeout(timer)
  }, [playing, at, last, cursor])

  const parts = useMemo(() => {
    const minutes = stops.map((stop, i) => ({ stay: (stop.to - stop.from) / 60_000, way: i && legs[i] !== 'gap' ? (stop.from - stops[i - 1].to) / 60_000 : 0 }))
    const known = Math.max(10, minutes.reduce((sum, one) => sum + one.stay + one.way, 0))
    return minutes.map(({ stay, way }, i) => ({ stay: Math.max(stay, known / 60), way: i ? (legs[i] === 'gap' ? known / 14 : Math.max(way, known / 90)) : 0 }))
  }, [stops, legs])
  const total = parts.reduce((sum, one) => sum + one.stay + one.way, 0)
  // Each stretch they were followed through without a break, for the times under the line.
  const stretches = stops.reduce<{ first: number; size: number }[]>((all, _, i) => {
    if (legs[i] === 'gap') all.push({ first: i, size: 0 })
    all[all.length - 1].size += parts[i].stay + (legs[i] === 'gap' ? 0 : parts[i].way)
    return all
  }, [])

  const find = (event: PointerEvent) => {
    let [best, least] = [0, Infinity]
    track.current?.querySelectorAll('[data-stop]').forEach((element, i) => {
      const { left, right } = element.getBoundingClientRect()
      const off = Math.max(left - event.clientX, event.clientX - right, 0)
      if (off < least) [best, least] = [i, off]
    })
    go(best)
  }
  const stop = stops[at]
  const near = nearWords(report, stop.at)
  return (
    <div className="gs-trail" data-small={small ? '' : undefined}>
      <div
        className="gs-plot gs-track"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          find(event)
        }}
        onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && find(event)}
        ref={track}
      >
        <div aria-hidden="true" className="gs-track-line">
          {stops.map((one, i) => (
            <span className="contents" key={one.from}>
              {i ? <i data-leg={legs[i]} data-past={i <= at ? '' : undefined} style={{ flexGrow: parts[i].way }} /> : null}
              <b data-on={i === at ? '' : undefined} data-past={i <= at ? '' : undefined} data-stop="" style={{ flexGrow: parts[i].stay }} />
            </span>
          ))}
        </div>
        <input aria-label="A place on their way, by time" aria-valuetext={sayStop(report, stop)} max={last} min={0} onChange={(event) => go(Number(event.target.value))} step={1} type="range" value={at} />
      </div>
      <div aria-hidden="true" className="gs-track-times">
        {stretches.map(({ first, size }, i) => (
          <span key={first} style={{ flexGrow: size, marginLeft: i ? `${(parts[first].way / total) * 100}%` : undefined }}>
            {size / total > (small ? 0.3 : 0.22) ? `${dateShort(dayOf(stops[first].from))} ${timeWords(stops[first].from)}` : null}
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex items-start gap-3">
        <div className="gs-trail-steps">
          <button aria-label="The place before" disabled={at === 0} onClick={() => go(at - 1)} type="button">
            <Shape d="M10 3 5 8l5 5" />
          </button>
          <button
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => {
              if (!playing && at >= last) cursor.set(0)
              setPlaying(!playing)
            }}
            type="button"
          >
            <Shape d={playing ? 'M5.5 3v10M10.5 3v10' : 'M5 3l8 5-8 5z'} full={!playing} />
          </button>
          <button aria-label="The next place" disabled={at === last} onClick={() => go(at + 1)} type="button">
            <Shape d="M6 3l5 5-5 5" />
          </button>
        </div>
        <p className="gs-trail-said">
          <b className="block font-semibold text-ink-900">
            {sayDay(stop)}, {stayWords(stop)} UTC
          </b>
          <span className="block text-ink-900">
            {near ? near[0].toUpperCase() + near.slice(1) : 'Open country'}, X {stop.at[0]} Z {stop.at[1]}
            {stop.to > stop.from ? '' : ', seen once'}
          </span>
          <span className="block text-ink-500">{at ? legWords(legs[at], stops[at - 1], stop) : 'The first of the places here.'}</span>
        </p>
      </div>
    </div>
  )
}

const Shape = ({ d, full }: { d: string; full?: boolean }) => (
  <svg aria-hidden="true" height={16} viewBox="0 0 16 16" width={16}>
    <path d={d} fill={full ? 'currentColor' : 'none'} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
  </svg>
)

export const TRAIL_NOTE = 'They were seen at each place and not between: the lines are straight joins, not the way they took. Dashed is a teleport or a flight. Hatched, or no line, is when nobody saw them.'

/** The same in words, stop by stop, the last first. */
export function TrailLog({ player, report }: { player: PlayerFile; report: Report }) {
  const trail = useTrail(player)
  if (!trail) return null
  const { stops, legs } = trail
  return (
    <>
      <p className="text-[15px] leading-snug text-ink-700">
        {count(stops.length, 'place')} since {sayDay(stops[0])}, {timeWords(stops[0].from)} UTC.
      </p>
      <details className="gs-more">
        <summary>One by one</summary>
        <ol className="mt-1 space-y-2">
          {stops
            .map((stop, i) => (
              <li className="text-[14px] leading-snug text-ink-700" key={stop.from}>
                <b className="font-semibold text-ink-900">
                  {sayDay(stop)}, {stayWords(stop)}
                </b>{' '}
                {nearWords(report, stop.at) ?? 'in open country'}. {i ? <span className="text-ink-500">{legWords(legs[i], stops[i - 1], stop)}</span> : null}
              </li>
            ))
            .reverse()}
        </ol>
      </details>
    </>
  )
}

/** The whole of it for a file: the sketch, and the line of time under it. */
export function Trail({ player, report }: { player: PlayerFile; report: Report }) {
  const trail = useTrail(player)
  const [cursor] = useState<Cursor>(() => createStore<number | null>(null))
  if (!trail) return null
  return (
      <div className="gs-trail-both">
        <TrailSketch cursor={cursor} player={player} report={report} trail={trail} />
        <div>
          <TrailTrack cursor={cursor} report={report} trail={trail} />
          <p className="mt-3 text-[13px] leading-snug text-ink-500">
            {count(trail.stops.length, 'place')}, by readings five to fifteen minutes apart and no finer than a chunk. {TRAIL_NOTE}
          </p>
        </div>
      </div>
  )
}

function TrailSketch({ player, report, trail: { stops, legs }, cursor }: { player: PlayerFile; report: Report; trail: Trodden; cursor: Cursor }) {
  const chosen = useStore(cursor)
  const at = Math.min(chosen ?? stops.length - 1, stops.length - 1)
  const here = stops[at]
  const fit = useMemo(() => stops.map((stop) => stop.at), [stops])
  return (
    <Sketch
      fit={fit}
      focus={here.at}
      lines={stops.flatMap((stop, i) => {
        const kind = legs[i]
        return i && kind !== 'gap' ? [{ key: String(i), from: stops[i - 1].at, to: stop.at, kind, state: i === at ? 'on' : i < at ? 'done' : 'later' }] : []
      })}
      marks={[{ at: here.at, size: 34 }]}
      report={report}
    >
      {(place) => (
        <div aria-hidden="true">
          {stops.map((stop, i) => (
            <span className="gs-stop" data-state={i <= at ? 'done' : 'later'} key={stop.from} onClick={() => cursor.set(i)} style={{ ...place(stop.at), ['--gs-size' as string]: `${(7 + Math.min(9, Math.sqrt((stop.to - stop.from) / 60_000))).toFixed(1)}px` }} />
          ))}
          <span className="gs-stop-here" data-slide={legs[at] === 'way' ? '' : undefined} style={place(here.at)}>
            <Face name={player.name} px={24} />
          </span>
        </div>
      )}
    </Sketch>
  )
}
