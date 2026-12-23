'use client'

import { useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { GatheringPlace, Report, Route } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { gatheringKey, MOODS, placeWords, routeKey, type Mood } from './places'
import { HourStrip, Named, OursTag, SureMark } from './marks'
import { Sketch } from './Sketch'
import { agoWords, count, spanWords, peakOf } from './words'

/**
 * Where people gather and the trips they make: on a sketch with the list
 * beside it on /govsec, and the same words in the map's panel. A battle is
 * known from the battle record; "likely a fight" is worked out from who was
 * there and whether anyone was hurt; and each has its own mark, so that the
 * colour never says it alone.
 */

const MOOD_MARKS: Record<Mood, string> = {
  battle: 'M3.5 3.5l9 9M12.5 3.5l-9 9M3 10l3 3M13 10l-3 3',
  clash: 'M9 2 4.5 9H8l-1 5 4.5-7H8z',
  calm: 'M4 8.01V8M8 8.01V8M12 8.01V8',
}
/** Crossed swords, a spark, or three standing about. */
export const moodMark = (mood: Mood) =>
  `<svg aria-hidden="true" viewBox="0 0 16 16"><path d="${MOOD_MARKS[mood]}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${mood === 'calm' ? 3 : 1.8}"/></svg>`
export const MoodMark = ({ mood, className }: { mood: Mood; className?: string }) => <span aria-hidden="true" className={cn('gs-mood', className)} dangerouslySetInnerHTML={{ __html: moodMark(mood) }} data-mood={mood} />

/** The place itself: a town's name leads to its file. */
export const PlaceName = ({ place }: { place: { town: string | null; near: string | null } }) =>
  place.town ? <Named kind="town" name={place.town} /> : place.near ? <>Open country near <Named kind="town" name={place.near} /></> : <>Open country</>

/** Who, when, how often and in what mood. */
export function GatheringView({ place, now, bare }: { place: GatheringPlace; now: number; bare?: boolean }) {
  const { mood, most, people, readings, days, sure, last, hours, who } = place
  return (
    <div>
      {bare ? null : (
        <h4 className="flex flex-wrap items-center gap-x-2 text-[18px] font-semibold leading-snug text-ink-900">
          <span>
            <PlaceName place={place} />
          </span>
          {place.ours && place.of === null ? <OursTag>With Azania’s own</OursTag> : null}
        </h4>
      )}
      <p className="mt-1 flex items-start gap-2 text-[15px] leading-snug text-ink-700">
        <MoodMark className="mt-px" mood={mood} />
        <span>
          <b className="font-semibold text-ink-900">{MOODS[mood].label}.</b> {MOODS[mood].words}
        </span>
      </p>
      <p className="mt-2 text-[15px] leading-snug text-ink-700">
        Up to {most} there at once, {count(people, 'different player', 'different players')} in all. Last seen {agoWords(last, now)}, at X {place.at[0]} Z {place.at[1]}.
      </p>
      <SureMark className="mb-3 mt-1" days={days} readings={readings} sure={sure} />
      <HourStrip hours={hours} now={now} sure={sure} unit="times">
        UTC. How many of its readings fell in each hour.
      </HourStrip>
      <h5 className="mt-2 text-[14px] font-semibold text-ink-900">{who.length < people ? `There most, of ${people}` : 'Who was there'}</h5>
      <ul className="gs-people mt-1.5">
        {who.map((one) => (
          <li key={one.name}>
            <span className="min-w-0">
              <Named kind="player" name={one.name} />
              <span className="text-[14px] text-ink-500"> {one.ours ? <OursTag /> : place.of ? null : one.nation ? spoken(one.nation) : 'no nation'}</span>
            </span>
            <span className="tabular-nums text-ink-700">
              {one.readings} of {readings}
            </span>
            <span aria-hidden="true" className="gs-session" data-sure={sure}>
              <i style={{ width: `${Math.min(1, one.readings / readings) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const briefly = (place: GatheringPlace) => {
  const peak = peakOf(place.hours)
  return `up to ${place.most}, ${count(place.readings, 'reading')} over ${count(place.days, 'day')}${peak && place.readings >= 6 ? `, mostly ${spanWords(peak)} UTC` : ''}`
}

/** Gatherings as rows: to choose one by, where `onPick` says what that does; else each unfolds. */
export function GatheringRows({ places, now, onPick, chosen }: { places: GatheringPlace[]; now: number; onPick?: (place: GatheringPlace) => void; chosen?: string | null }) {
  const row = (place: GatheringPlace) => (
    <>
      <MoodMark mood={place.mood} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink-900 [overflow-wrap:anywhere]">
          <span className="inline-block first-letter:uppercase">{placeWords(place)}</span>
          {place.ours && place.of === null ? <OursTag className="ml-2">With Azania’s own</OursTag> : null}
        </span>
        <span className="block text-[13px] text-ink-500">
          {MOODS[place.mood].label}, {briefly(place)}
        </span>
      </span>
    </>
  )
  return (
    <ul className="divide-y divide-sand-300/60">
      {places.map((place) => {
        const key = gatheringKey(place)
        return (
          <li key={key}>
            {onPick ? (
              <button aria-pressed={chosen === undefined ? undefined : chosen === key} className="gs-row" onClick={() => onPick(place)} type="button">
                {row(place)}
              </button>
            ) : (
              <details className="gs-unfold">
                <summary className="gs-row">{row(place)}</summary>
                <div className="pb-4 pl-8 pt-1">
                  <GatheringView bare now={now} place={place} />
                </div>
              </details>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const End = ({ end }: { end: Route['from'] }) => (end.town ? <Named kind="town" name={end.town} /> : <span>{placeWords(end)}</span>)

/** Trips made often, either way. */
export function RouteRows({ routes, also, top = Math.max(1, ...routes.map((route) => route.trips)) }: { routes: (Route & { players?: number })[]; also?: (route: Route, at: number) => ReactNode; /** The most trips a bar can show, where these are some of several. */ top?: number }) {
  return (
    <ul className="space-y-2.5">
      {routes.map((route, at) => (
        <li className="text-[15px] leading-snug" key={routeKey(route)}>
          <span className="text-ink-900">
            <span className="inline-block first-letter:uppercase">
              <End end={route.from} />
            </span>{' '}
            <span aria-label="and" className="px-0.5 text-ink-500" role="img">
              ⇄
            </span>{' '}
            <End end={route.to} />
          </span>
          <span aria-hidden="true" className="gs-session gs-route-bar" data-jump={route.jump ? '' : undefined}>
            <i style={{ width: `${(route.trips / top) * 100}%` }} />
          </span>
          <span className="mt-0.5 block text-[13px] tabular-nums text-ink-500">
            {count(route.trips, 'trip')} over {count(route.days, 'day')}
            {route.players ? `, by ${count(route.players, 'player')}` : ''}
            {route.jump ? '. Mostly too fast for a horse: a teleport or a flight' : ''}.
          </span>
          {also?.(route, at)}
        </li>
      ))}
    </ul>
  )
}

export const ROUTE_NOTE = 'A trip is from one place they stayed at to the next, counted either way. The line is a straight join, not the road.'

const FIRST = 6
/** A gathering's mark on the sketch, in pixels: wider for more at once. */
const wide = ({ most }: GatheringPlace) => Math.min(44, 18 + 1.8 * most)

/** Gatherings on a sketch, with the routes under them, the one chosen told beside it, and all of them as a list. */
export function Ground({ report, now, places, routes = [], moods }: { report: Report; now: number; places: GatheringPlace[]; routes?: (Route & { players?: number })[]; moods?: boolean }) {
  const [mood, setMood] = useState<Mood | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const shown = mood ? places.filter((place) => place.mood === mood) : places
  const place = shown.find((one) => gatheringKey(one) === chosen) ?? shown[0]
  const heaviest = Math.max(1, ...routes.map((route) => route.trips))
  const kinds = (['battle', 'clash', 'calm'] as const).filter((one) => places.some((other) => other.mood === one))
  const rows = (some: GatheringPlace[]) => <GatheringRows chosen={place ? gatheringKey(place) : null} now={now} onPick={(one) => setChosen(gatheringKey(one))} places={some} />
  return (
    <div>
      {moods && kinds.length > 1 ? (
        <div aria-label="Which gatherings" className="mb-3 flex flex-wrap gap-2" role="group">
          <button aria-pressed={mood === null} className="gs-filter" onClick={() => setMood(null)} type="button">
            All {places.length}
          </button>
          {kinds.map((one) => (
            <button aria-pressed={mood === one} className="gs-filter gap-1.5" key={one} onClick={() => setMood(one)} type="button">
              <MoodMark mood={one} />
              {MOODS[one].label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="gs-ground">
        <div>
          <Sketch
            fit={[...shown.map((one) => one.at), ...routes.flatMap((route) => [route.from.at, route.to.at])]}
            focus={place?.at}
            lines={routes.map((route) => ({ key: routeKey(route), from: route.from.at, to: route.to.at, kind: route.jump ? 'jump' : 'way', width: 1.5 + 3 * (route.trips / heaviest) }))}
            marks={shown.map((one) => ({ at: one.at, size: wide(one) }))}
            report={report}
          >
            {(at) =>
              // The large first, so that the small stand on them.
              [...shown].sort((a, b) => b.most - a.most).map((one) => (
                <button
                  aria-label={`${placeWords(one)}: ${MOODS[one.mood].label}, up to ${one.most}`}
                  aria-pressed={one === place}
                  className="gs-gather"
                  data-low={one.sure === 'low' ? '' : undefined}
                  data-mood={one.mood}
                  key={gatheringKey(one)}
                  onClick={() => setChosen(gatheringKey(one))}
                  style={{ ...at(one.at), ['--gs-size' as string]: `${wide(one)}px` }}
                  type="button"
                >
                  <MoodMark mood={one.mood} />
                </button>
              ))
            }
          </Sketch>
          <p className="mt-2 text-[13px] leading-snug text-ink-500">
            {shown.length ? 'Three or more within some 50 blocks of each other, in two readings or more. Larger: more at once. Dashed: little to go on.' : ''}
            {routes.length ? ` ${shown.length ? 'Lines are usual trips, thicker for more. ' : ''}${ROUTE_NOTE}` : ''}
          </p>
          {shown.length > 1 ? (
            <div className="mt-3">
              {rows(shown.slice(0, FIRST))}
              {shown.length > FIRST ? (
                <details className="gs-more border-t border-sand-300/60 pt-1">
                  <summary>The other {shown.length - FIRST}</summary>
                  {rows(shown.slice(FIRST))}
                </details>
              ) : null}
            </div>
          ) : null}
        </div>
        {place ? (
          <div className="gs-ground-said">
            <GatheringView key={gatheringKey(place)} now={now} place={place} />
          </div>
        ) : null}
      </div>
    </div>
  )
}
