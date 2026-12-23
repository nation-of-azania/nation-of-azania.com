'use client'

import { useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { type NationFile, type PlayerFile, type Report, type SessionCount } from '@/govsec/report'
import { RULES } from '@/maps/battle'
import { spoken } from '@/maps/data'

import { Cells, DayAxis, DaysChart, HourAxis, Plot, Reading, Scale, SessionKey, usePoint, WeekChart } from './charts'
import {
  chartDays,
  countWords,
  dailyOf,
  dateLong,
  dateWords,
  dayUnderWay,
  historyOf,
  lately,
  mostIn,
  numberWords,
  onAt,
  sessionHoursUtc,
  shareWords,
  together,
  WEEK,
  weekBasis,
  weekHourOf,
  weekHourWords,
  weekOf,
  type Values,
} from './figures'
import { LINK, Named, OursTag, SessionBar, sessionWords, strengthAt, SureMark, topOf } from './marks'
import { agoWords, count, homeOf, isQuiet, hourWords, listed, serverHour, sessionNow } from './words'

/**
 * What can be looked into, on the briefing and in the files: a week or a
 * run of days whose every hour or day opens onto the players behind it,
 * who's on when, and the nations at each battle session. Each is nothing
 * at all where the report has no figures for it.
 */

type Shown = { report: Report; now: number }

const Note = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cn('text-[13px] leading-snug text-ink-500', className)}>{children}</p>

/** The players behind an hour or a day, by how much of it they were on. */
function People({ people, at, from, empty, show = 8 }: { at: number; people: { player: PlayerFile; share: number }[]; from?: boolean; empty: string; show?: number }) {
  const [all, setAll] = useState(false)
  if (!people.length) return <p className="text-[15px] text-ink-700">{empty}</p>
  const shown = all || people.length <= show + 2 ? people : people.slice(0, show)
  return (
    <>
      <ul className="gs-people">
        {shown.map(({ player, share }) => (
          <li key={player.name}>
            <span className="min-w-0 truncate">
              <Named kind="player" name={player.name} />
              <span className="text-[13px] text-ink-500">
                {from && player.nation ? ` ${spoken(player.nation)}` : ''}
                {isQuiet(player, at) ? ` last on ${agoWords(player.seen, at)}` : ''}
              </span>
            </span>
            <span className="tabular-nums text-ink-700">{shareWords(share)}</span>
            <i aria-hidden="true" className="gs-session" data-sure={player.online.sure}>
              <i style={{ width: `${share * 100}%` }} />
            </i>
          </li>
        ))}
      </ul>
      {shown.length < people.length ? (
        <button className={cn(LINK, 'mt-1 min-h-8 text-[15px]')} onClick={() => setAll(true)} type="button">
          The other {people.length - shown.length}
        </button>
      ) : null}
    </>
  )
}

/**
 * A nation's week, or that of everyone abroad, and who's usually on at the
 * hour chosen: the one it is now until another is.
 */
export function WeekExplorer({ report, now, week, players, from }: Shown & { week: Values; players: PlayerFile[]; from?: boolean }) {
  const point = usePoint()
  const top = Math.max(1, Math.ceil(mostIn(week)))
  const say = (at: number) => `${weekHourWords(at)}: ${week[at] === null ? 'no reading' : `${numberWords(week[at]!)} online, on average`}`
  const hour = point.chosen ?? weekHourOf(now)
  const people = onAt(players, { hour })
  return (
    <div>
      <WeekChart label="An hour of the week" now={now} point={point} say={say} top={top} values={week} />
      <Reading onClear="Back to now" point={point} say={say}>
        UTC. How many were online, on average. Choose an hour to see who.
      </Reading>
      <Note className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
        <Scale top={top} words={String} />
        <SessionKey />
        <span>{weekBasis(report)}</span>
      </Note>
      <h4 className="mt-4 text-[15px] font-semibold text-ink-900">
        {point.chosen === null ? 'Usually on now' : 'Usually on'}, {weekHourWords(hour)}
      </h4>
      <div className="mt-1.5">
        <People at={now} empty="Nobody in particular." from={from} key={hour} people={people} />
      </div>
      <Note className="mt-2">How often each was online in that hour. Only those online on five days or more have a week.</Note>
    </div>
  )
}

/** A town's or a nation's days: how many different residents came on, and who on the day chosen. */
export function DaysExplorer({ report, daily, players }: { report: Report; daily: Values; players: PlayerFile[] }) {
  const point = usePoint()
  const days = chartDays(report)
  const underWay = dayUnderWay(report)
  const say = (at: number) => `${dateLong(days[at])}: ${daily[at] ? `${countWords(daily[at]!)} came on` : 'nobody came on'}${days[at] === underWay ? ', so far' : ''}`
  return (
    <div>
      <DaysChart days={days} label="A day" point={point} say={say} top={topOf(mostIn(daily), false)} values={daily} />
      <Reading onClear="Every day" point={point} say={say}>
        Different residents online each day, UTC, {mostIn(daily) ? `${countWords(mostIn(daily))} at most` : 'none so far'}. Choose a day to see who.
      </Reading>
      {point.chosen !== null ? (
        <div className="mt-3">
          <People at={report.at} empty="None of those with a week of their own." key={point.chosen} people={onAt(players, { day: point.chosen })} />
          <Note className="mt-2">How much of that day each was online. Only those online on five days or more are named.</Note>
        </div>
      ) : null}
    </div>
  )
}

/**
 * Who's on when: a line for each player, an hour to a column, and beside it
 * how often at the hour chosen, which is also the order they stand in. It
 * opens on the hour the next battle session starts at.
 */
export function Timeline({ players, now, show = 12 }: { players: PlayerFile[]; now: number; show?: number }) {
  const next = sessionNow(now).utc
  const held = usePoint(next)
  // Always one hour: letting go of it goes back to the next session's.
  const point = { ...held, setChosen: (at: number | null) => held.setChosen(at ?? next) }
  const [all, setAll] = useState(false)
  const known = players.filter((player) => mostIn(player.hours) > 0)
  if (!known.length) return null
  const hour = point.chosen ?? next
  const shareAt = (player: PlayerFile, at: number) => player.hours[at] ?? 0
  const rows = [...known].sort((a, b) => shareAt(b, hour) - shareAt(a, hour) || b.online.readings - a.online.readings)
  const shown = all || rows.length <= show + 2 ? rows : rows.slice(0, show)
  const looked = point.over ?? hour
  const span = (at: number) => `${hourWords(at)} to ${hourWords(at + 1)} UTC`
  const likely = (at: number) => known.filter((player) => shareAt(player, at) >= 0.25)
  const say = (at: number) => {
    const some = likely(at)
    return `${span(at)}: ${some.length ? `${listed(some.slice(0, 4).map((player) => player.name).concat(some.length > 4 ? [`${some.length - 4} more`] : []))} in a quarter of readings or more` : 'nobody in as many as a quarter of readings'}`
  }
  return (
    <div>
      <p className="text-[15px] leading-snug text-ink-700">
        <span className="font-semibold text-ink-900">{span(looked)}</span>
        {looked === next ? `, when the next battle session starts (${hourWords(serverHour(looked, now))} server time)` : sessionHoursUtc(now).includes(looked) ? `, when a battle session starts (${hourWords(serverHour(looked, now))} server time)` : ''}
        : {likely(looked).length ? `${likely(looked).length} of ${known.length} ${likely(looked).length === 1 ? 'is' : 'are'} on in a quarter of readings or more.` : 'nobody is on in as many as a quarter of readings.'}
      </p>
      <div className="gs-times mt-3">
        <span />
        <HourAxis now={now} />
        <span />
        <ul className="contents">
          {shown.map((player, row) => (
            <li className="contents" key={player.name}>
              <span className="gs-times-name" style={{ gridRow: row + 2 }}>
                <Named className="min-w-0 truncate" kind="player" name={player.name} />
                {isQuiet(player, now) ? <span className="ml-1.5 shrink-0 text-[13px] text-ink-500">quiet</span> : null}
              </span>
              <span className={cn('gs-times-share', player.online.sure === 'low' && 'italic text-ink-500')} style={{ gridRow: row + 2 }}>
                {shareWords(shareAt(player, looked))}
              </span>
            </li>
          ))}
        </ul>
        <div className="gs-times-plot" style={{ gridRow: `2 / span ${shown.length}` }}>
          <Plot className="h-full" cols={24} label="An hour of the day, UTC" point={point} say={say} start={next}>
            <Cells cols={24} top={1} values={shown.flatMap((player) => player.hours)} />
          </Plot>
        </div>
      </div>
      {shown.length < rows.length ? (
        <button className={cn(LINK, 'mt-1 min-h-8 text-[15px]')} onClick={() => setAll(true)} type="button">
          The other {rows.length - shown.length}
        </button>
      ) : null}
      <Note className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <span>How often each was online in the hour. Choose another to put them in its order. In italics, on little to go on{shown.some((player) => isQuiet(player, now)) ? '; quiet, not online for a week or more' : ''}.</span>
        <Scale top={1} words={shareWords} />
        <SessionKey />
      </Note>
    </div>
  )
}

/** A nation's battle sessions one after another, a line for each hour they start at. */
export function SessionHistory({ report, nation }: { report: Report; nation: NationFile }) {
  const point = usePoint()
  const days = chartDays(report)
  const lines = RULES.sessionHours.flatMap((hour) => {
    const values = historyOf(nation, hour)
    return values ? [{ hour, values }] : []
  })
  const values = lines.flatMap((line) => line.values)
  if (!days.length || !mostIn(values)) return null
  const top = Math.max(1, mostIn(values))
  const say = (at: number) => {
    const value = values[at]
    return `${dateWords(days[at % days.length])}, ${hourWords(lines[Math.floor(at / days.length)].hour)} server time: ${value === null ? 'not read' : value ? `${countWords(value)} at most` : 'nobody on'}`
  }
  return (
    <div className="mt-5">
      <h4 className="text-[15px] font-semibold text-ink-900">Session by session</h4>
      <div className="gs-history mt-2">
        <div aria-hidden="true" className="gs-history-hours">
          {lines.map((line) => (
            <span key={line.hour}>{hourWords(line.hour)}</span>
          ))}
        </div>
        <Plot cols={days.length} label="A battle session" point={point} rows={lines.length} say={say} start={days.length - 1}>
          <Cells className="gs-history-cells" cols={days.length} top={top} values={values} />
        </Plot>
        <span />
        <DayAxis days={days} />
      </div>
      <Reading point={point} say={say}>
        The most online at once in each, by the day it began (UTC).
      </Reading>
      <Note className="mt-1">
        <Scale top={top} words={String} />
      </Note>
    </div>
  )
}

/** A player's week, hour by hour. */
export function PlayerWeek({ player, report, now }: Shown & { player: PlayerFile }) {
  const point = usePoint()
  const week = weekOf(player)
  if (!week) return null
  const say = (at: number) => `${weekHourWords(at)}: ${week[at] === null ? 'no reading' : week[at] ? `online in ${shareWords(week[at]!)} of readings` : 'never online'}`
  return (
    <>
      <WeekChart label="An hour of the week" now={now} point={point} say={say} top={1} values={week} />
      <Reading point={point} say={say}>
        UTC. How often they were online, hour by hour.
      </Reading>
      <Note className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
        <Scale top={1} words={shareWords} />
        <SessionKey />
        <span>{weekBasis(report)}</span>
      </Note>
      <SureMark className="mt-1" {...player.online} was="online" />
    </>
  )
}

/** A player's days, one after another. */
export function PlayerDays({ player, report }: { player: PlayerFile; report: Report }) {
  const point = usePoint()
  const daily = dailyOf(player)
  const days = chartDays(report)
  if (!daily || !days.length) return null
  const underWay = dayUnderWay(report)
  const say = (at: number) => `${dateLong(days[at])}: ${daily[at] ? `online in ${shareWords(daily[at]!)} of the day’s readings` : 'not online'}${days[at] === underWay ? ', so far' : ''}`
  const top = topOf(mostIn(daily), true)
  return (
    <>
      <DaysChart days={days} label="A day" point={point} say={say} top={top} values={daily} />
      <Reading point={point} say={say}>
        How much of each day they were online, UTC; {shareWords(mostIn(daily))} at most. On {count(player.online.days, 'day')} of {days.length}.
      </Reading>
    </>
  )
}

/** The battle sessions a player was on for, of those read. */
export function Attended({ player, next }: { player: PlayerFile; next: number }) {
  return (
    <>
      <ul className="space-y-2">
        {player.attended!.map(({ hour, came, of }) => (
          <li key={hour}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
              <span className={hour === next ? 'font-semibold text-ink-900' : 'text-ink-700'}>
                {hourWords(hour)}
                {hour === next ? ', the next one' : ''}
              </span>
              <span className="tabular-nums text-ink-700">{came ? `on for ${came} of ${of}` : `none of ${of}`}</span>
            </span>
            <span aria-hidden="true" className="gs-session" data-sure={player.online.sure}>
              <i style={{ width: `${(came / of) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <Note className="mt-2">Server time. Sessions they were online for at some moment; whether they fought is in their battle record.</Note>
    </>
  )
}

/** Those often online at the same time: a matter of hours alone, so said apart from who they're seen near. */
export function Peers({ player }: { player: PlayerFile }) {
  return (
    <>
      <ul className="space-y-1.5">
        {player.peers!.map((peer) => (
          <li className="text-[15px]" key={peer.name}>
            <Named kind="player" name={peer.name} />
            <span className="text-[14px] text-ink-500">
              {' '}
              {peer.ours ? <OursTag /> : peer.nation ? `of ${spoken(peer.nation)}` : 'of no nation'}, {numberWords(peer.lift)} times as often as by chance, {count(peer.readings, 'reading')} over {count(peer.days, 'day')}
            </span>
          </li>
        ))}
      </ul>
      <Note className="mt-2">Online at once more than their usual hours and days would have it. It says nothing of where either was.</Note>
    </>
  )
}

const ORDERS = [
  { id: 'usual', label: 'Usually' },
  { id: 'most', label: 'At most' },
  { id: 'lately', label: 'Lately' },
] as const

/**
 * The nations abroad side by side at a battle session: the next one until
 * another is chosen. Every session behind the figures is there to choose,
 * and puts the nations in that day's order.
 */
export function Turnout({ report, now, home }: Shown & { home: string }) {
  const next = sessionNow(now).hour
  const [session, setSession] = useState<number | null>(null)
  const [order, setOrder] = useState<(typeof ORDERS)[number]['id']>('usual')
  const [all, setAll] = useState(false)
  const point = usePoint()
  const hour = session ?? next
  const days = chartDays(report)
  const { rows, absent } = strengthAt(report, hour)
  const read = report.nations.flatMap((nation) => nation.sessions).find((one) => one.hour === hour)
  const oursAt = homeOf(report)
  const ours = oursAt?.sessions.find((one) => one.hour === hour) ?? null
  const lines = rows.map((row) => {
    const history = historyOf(row.nation, hour)
    return { ...row, history, trend: history && lately(history) }
  })
  const drawn = days.length > 0 && lines.some((line) => line.history)
  const day = drawn ? point.chosen : null
  const onDay = (history: Values | null, at: number) => history?.[at] ?? 0
  const ranked =
    day !== null
      ? [...lines].filter((line) => onDay(line.history, day)).sort((a, b) => onDay(b.history, day) - onDay(a.history, day))
      : order === 'most'
        ? [...lines].sort((a, b) => b.session.most - a.session.most)
        : order === 'lately'
          ? [...lines].sort((a, b) => (b.trend?.last ?? 0) - (a.trend?.last ?? 0))
          : lines
  const top = Math.max(1, ours?.most ?? 0, ...rows.map((row) => row.session.most))
  const shown = all ? ranked : ranked.slice(0, 12)
  const totals = drawn ? together(lines.flatMap((line) => (line.history ? [line.history] : [])), 'sum') : []
  const say = (at: number) => `${dateWords(days[at])}, ${hourWords(hour)} server time: ${totals[at] === null ? 'not read' : totals[at] ? `${totals[at]} from ${count(lines.filter((line) => onDay(line.history, at)).length, 'nation')}` : 'nobody on'}`
  const looked = point.at
  const words = (one: SessionCount, history: Values | null, trend: ReturnType<typeof lately>) => {
    if (drawn && looked !== null) return history?.[looked] === null ? 'not read' : onDay(history, looked) ? `${countWords(onDay(history, looked))} at most` : 'nobody on'
    if (order === 'lately' && trend) return `${numberWords(trend.last)} lately, ${numberWords(trend.before)} before`
    return sessionWords(one)
  }
  const line = (name: ReactNode, one: SessionCount, history: Values | null, trend: ReturnType<typeof lately>) => (
    <>
      <span className="gs-turnout-name">{name}</span>
      <span className="gs-turnout-words">{words(one, history, trend)}</span>
      <span className="gs-turnout-bar">
        {drawn && looked !== null ? (
          <SessionBar session={{ ...one, average: onDay(history, looked), most: onDay(history, looked) }} top={top} />
        ) : order === 'lately' && trend ? (
          <SessionBar session={{ ...one, average: trend.last, most: trend.last }} top={top} />
        ) : (
          <SessionBar session={one} top={top} />
        )}
      </span>
      {history ? (
        <Plot className="gs-turnout-days" cols={days.length} label="" point={point} quiet say={say}>
          <Cells cols={days.length} top={top} values={history} />
        </Plot>
      ) : null}
    </>
  )
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div aria-label="Battle session, server time" className="gs-tabs w-full max-w-sm" role="group">
          {RULES.sessionHours.map((one) => (
            <button aria-pressed={one === hour} key={one} onClick={() => setSession(one)} type="button">
              {hourWords(one)}
              {one === next ? <span className="ml-1.5 text-[13px] font-normal">next</span> : null}
            </button>
          ))}
        </div>
        {drawn ? (
          <div aria-label="Order" className="flex flex-wrap gap-2" role="group">
            {ORDERS.map((one) => (
              <button
                aria-pressed={day === null && order === one.id}
                className="gs-filter"
                key={one.id}
                onClick={() => {
                  setOrder(one.id)
                  point.setChosen(null)
                }}
                type="button"
              >
                {one.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {!read ? (
        <p className="mt-4 text-[16px] text-ink-700">No reading of that session yet.</p>
      ) : !rows.length ? (
        <p className="mt-4 text-[16px] text-ink-700">Nobody from abroad has been on for it.</p>
      ) : (
        <>
          <div className="gs-turnout mt-5" data-drawn={drawn ? '' : undefined}>
            {drawn ? (
              <div className="gs-turnout-row gs-turnout-total">
                <div className="gs-turnout-caption">
                  {point.at !== null ? (
                    <Reading onClear="Every session" point={point} say={say}>
                      {null}
                    </Reading>
                  ) : (
                    <Note>Server time. How many of a nation were online in the session. Choose a day to see that one alone.</Note>
                  )}
                </div>
                <div className="gs-turnout-days">
                  <DaysChart days={days} height="2.75rem" label="A day’s battle session" point={point} say={say} top={mostIn(totals) || 1} values={totals} />
                </div>
              </div>
            ) : (
              <Note className="mb-2">Server time. How many of a nation were online during the session.</Note>
            )}
            {ours ? (
              <div className="gs-turnout-row gs-ours border-b border-sand-300 pb-3">
                {line(
                  <a className={LINK} href={home}>
                    Azania, for comparison
                  </a>,
                  ours,
                  oursAt && historyOf(oursAt, hour),
                  oursAt && historyOf(oursAt, hour) && lately(historyOf(oursAt, hour)!),
                )}
              </div>
            ) : null}
            <ol>
              {shown.map(({ nation, session: one, history, trend }) => (
                <li className="gs-turnout-row" key={nation.name}>
                  {line(<Named className="min-w-0 truncate" kind="nation" name={nation.name} />, one, history, trend)}
                </li>
              ))}
            </ol>
          </div>
          {ranked.length > shown.length ? (
            <button className={cn(LINK, 'mt-2 min-h-8 text-[15px]')} onClick={() => setAll(true)} type="button">
              The other {ranked.length - shown.length}
            </button>
          ) : null}
          <Note className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            {day !== null ? <span>Nobody on from {count(lines.length + absent - ranked.length, 'other nation')} that day.</span> : absent ? <span>Nobody on from {count(absent, 'other nation')}.</span> : null}
            {order === 'lately' && day === null ? <span>Lately: the most online at once in each session, on average over the last seven and over all before.</span> : null}
            {drawn ? <Scale top={top} words={String} /> : null}
            <SureMark days={read.days} readings={read.readings} sure={read.sure} />
          </Note>
        </>
      )}
    </div>
  )
}

/** The week of every nation given, added up; null without figures. */
export function weekTogether(nations: NationFile[]): Values | null {
  const weeks = nations.flatMap((nation) => (nation.week?.length === WEEK ? [nation.week] : []))
  return weeks.length ? together(weeks, 'sum') : null
}

