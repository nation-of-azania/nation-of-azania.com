'use client'

import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { NationFile, PlayerFile, Report } from '@/govsec/report'
import { RULES } from '@/maps/battle'
import { spoken } from '@/maps/data'

import { DaysChart, Reading, Scale, SessionKey, usePoint, WeekChart, type Point } from './charts'
import { chartDays, countsOf, countWords, dailyOf, dateWords, mostIn, numberWords, shareWords, together, weekHourWords, weekOf, type Values } from './figures'
import { Finder } from './Finder'
import { LINK, Named, OursTag, SessionBar, sessionWords, SureMark, topOf } from './marks'
import { agoWords, COMPARED, compareHash, count, hourWords, nationIn, playerIn, sessionNow, type Compared } from './words'

/**
 * Two or three players or nations side by side: the same charts one under
 * another on one scale, and a point chosen on one is chosen on all. Azania's
 * own are only ever set beside each other.
 */

type One = { name: string; week: Values | null; daily: Values | null }

export function Compare({ compared, report, now }: { compared: Compared; report: Report; now: number }) {
  const { kind } = compared
  const all: (PlayerFile | NationFile)[] = compared.names.flatMap((name) => (kind === 'player' ? playerIn(report, name) : nationIn(report, name)) ?? [])
  const side = all[0]?.ours ? 'ours' : 'abroad'
  const files = all.filter((file) => Boolean(file.ours) === (side === 'ours'))
  const names = files.map((file) => file.name)
  const to = (some: string[], of: Compared['kind'] = kind) => `#${compareHash({ kind: of, names: some })}`
  const next = sessionNow(now).hour
  return (
    <article className={cn('max-w-5xl', side === 'ours' && files.length > 0 && 'gs-ours')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <a className={cn(LINK, 'text-[15px]')} href="#">
          Back to the briefing
        </a>
        {side === 'ours' && files.length ? <OursTag>Azania’s own, directors only</OursTag> : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="font-azeegle text-[2rem] font-semibold leading-tight tracking-[-0.01em] text-ink-900 md:text-[2.5rem]">Side by side</h1>
        <div aria-label="Compare" className="flex gap-2" role="group">
          {(['nation', 'player'] as const).map((one) => (
            <a aria-current={one === kind ? 'true' : undefined} className="gs-filter" href={to(one === kind ? names : [], one)} key={one}>
              {one === 'nation' ? 'Nations' : 'Players'}
            </a>
          ))}
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {files.map((file) => (
          <li className="gs-picked" key={file.name}>
            <Named kind={kind} name={file.name} />
            <a aria-label={`Leave out ${spoken(file.name)}`} href={to(names.filter((name) => name !== file.name))}>
              ×
            </a>
          </li>
        ))}
      </ul>
      {files.length < COMPARED ? (
        <div className="mt-3 max-w-xl">
          <Finder
            fixed={{ kind, without: names, ...(files.length > 0 && { side }) }}
            key={names.join()}
            now={now}
            onPick={(subject) => (window.location.hash = to([...names, subject.name]))}
            placeholder={files.length ? `Add another ${kind}` : `Choose a ${kind}`}
            report={report}
          />
        </div>
      ) : null}
      {files.length > 1 ? (
        <div className="mt-9 space-y-10">
          <Sessions files={files} next={next} />
          <Week files={files} kind={kind} now={now} />
          <Days files={files} kind={kind} report={report} />
        </div>
      ) : (
        <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-700">{files.length ? 'One is a file. Add another to compare.' : `Choose two or three ${kind}s, and their hours, days and battle sessions are set side by side.`}</p>
      )}
    </article>
  )
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="font-display text-xl font-medium leading-tight text-sea-900">{title}</h2>
    <div className="mt-3">{children}</div>
  </section>
)

const isNation = (file: PlayerFile | NationFile): file is NationFile => 'sessions' in file

/** Each battle session, and all of them at it. */
function Sessions({ files, next }: { files: (PlayerFile | NationFile)[]; next: number }) {
  const nations = files.filter(isNation)
  const players = files.filter((file): file is PlayerFile => !isNation(file))
  const top = Math.max(1, ...nations.flatMap((nation) => nation.sessions.map((one) => one.most)))
  if (!nations.length && !players.some((player) => player.attended)) return null
  return (
    <Part title="At the battle sessions">
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-3">
        {RULES.sessionHours.map((hour) => (
          <div key={hour}>
            <h3 className="border-b border-sand-300 pb-1 text-[15px] font-semibold text-ink-900">
              {hourWords(hour)}
              {hour === next ? ', the next one' : ''}
            </h3>
            <ul className="mt-2 space-y-2.5 text-[15px]">
              {nations.map((nation) => {
                const session = nation.sessions.find((one) => one.hour === hour)
                return (
                  <li key={nation.name}>
                    <span className="flex flex-wrap justify-between gap-x-3">
                      <span className="text-ink-900">{spoken(nation.name)}</span>
                      <span className="tabular-nums text-ink-700">{session ? sessionWords(session) : 'not read'}</span>
                    </span>
                    {session ? <SessionBar session={session} top={top} /> : null}
                  </li>
                )
              })}
              {players.map((player) => {
                const session = player.attended?.find((one) => one.hour === hour)
                return (
                  <li key={player.name}>
                    <span className="flex flex-wrap justify-between gap-x-3">
                      <span className="min-w-0 truncate text-ink-900">{player.name}</span>
                      <span className="tabular-nums text-ink-700">{session ? `on for ${session.came} of ${session.of}` : 'too few days'}</span>
                    </span>
                    {session ? (
                      <span aria-hidden="true" className="gs-session" data-sure={player.online.sure}>
                        <i style={{ width: `${(session.came / session.of) * 100}%` }} />
                      </span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-ink-500">Server time.</p>
      {nations[0]?.sessions[0] ? <SureMark days={nations[0].sessions[0].days} readings={nations[0].sessions[0].readings} sure={nations[0].sessions[0].sure} /> : null}
    </Part>
  )
}

/** Their weeks on one scale; of players, also the hours that find all of them. */
function Week({ files, kind, now }: { files: (PlayerFile | NationFile)[]; kind: Compared['kind']; now: number }) {
  const point = usePoint()
  const lines: One[] = files.map((file) => ({ name: file.name, week: isNation(file) ? (file.week ?? null) : weekOf(file), daily: null }))
  const drawn = lines.filter((line) => line.week)
  if (!drawn.length) return null
  const share = kind === 'player'
  const top = share ? 1 : Math.max(1, Math.ceil(Math.max(...drawn.map((line) => mostIn(line.week!)))))
  const figure = (value: number | null) => (value === null ? 'no reading' : share ? shareWords(value) : numberWords(value))
  const shared = share && drawn.length === files.length ? together(drawn.map((line) => line.week!), 'least') : null
  const best = shared && mostIn(shared) ? shared.indexOf(mostIn(shared)) : null
  const chart = (name: string, values: Values, at: Point) => <WeekChart label={`${name}: an hour of the week`} now={now} point={at} say={(hour) => `${weekHourWords(hour)}: ${figure(values[hour])}`} top={top} values={values} />
  return (
    <Part title="Through the week">
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
        {lines.map((line) => (
          <div key={line.name}>
            <h3 className="mb-1 flex justify-between gap-3 text-[15px] font-semibold text-ink-900">
              <span className="min-w-0 truncate">{share ? line.name : spoken(line.name)}</span>
              {point.at !== null && line.week ? <span className="shrink-0 tabular-nums">{figure(line.week[point.at])}</span> : null}
            </h3>
            {line.week ? chart(line.name, line.week, point) : <p className="text-[15px] text-ink-500">Online on too few days for a week.</p>}
          </div>
        ))}
      </div>
      <Reading onClear="Any hour" point={point} say={(at) => `${weekHourWords(at)}.`}>
        UTC. {share ? 'How often each was online' : 'How many of each were online, on average'}. Choose an hour to read all of them at it.
      </Reading>
      <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-500">
        <Scale top={top} words={share ? shareWords : String} />
        <SessionKey />
      </p>
      {shared ? (
        <p className="mt-3 max-w-2xl text-[16px] leading-snug text-ink-900">
          {best === null ? 'There’s no hour of the week at which all of them have been online.' : `The best hour to find all of them: ${weekHourWords(best)}, when each is online in ${shareWords(shared[best]!)} of readings or more.`}
        </p>
      ) : null}
      {share ? (
        <div className="mt-3 space-y-1">
          {(files as PlayerFile[]).map((player) => (
            <p className="flex flex-wrap items-baseline gap-x-2 text-[14px] text-ink-700" key={player.name}>
              {player.name}, last online {agoWords(player.seen, now)} <SureMark {...player.online} was="online" />
            </p>
          ))}
        </div>
      ) : null}
    </Part>
  )
}

/** Their days, one line each, on one scale. */
function Days({ files, kind, report }: { files: (PlayerFile | NationFile)[]; kind: Compared['kind']; report: Report }) {
  const point = usePoint()
  const days = chartDays(report)
  const lines: One[] = files.map((file) => ({ name: file.name, week: null, daily: isNation(file) ? countsOf(file.daily) : dailyOf(file) }))
  const drawn = lines.filter((line) => line.daily)
  if (!days.length || !drawn.length) return null
  const share = kind === 'player'
  const top = topOf(Math.max(...drawn.map((line) => mostIn(line.daily!))), share)
  const figure = (value: number | null) => (share ? shareWords(value ?? 0) : `${countWords(value ?? 0)} on`)
  return (
    <Part title="Day by day">
      <div className="max-w-3xl space-y-4">
        {drawn.map((line) => (
          <div key={line.name}>
            <h3 className="mb-1 flex justify-between gap-3 text-[15px] font-semibold text-ink-900">
              <span className="min-w-0 truncate">{share ? line.name : spoken(line.name)}</span>
              {point.at !== null ? <span className="shrink-0 tabular-nums">{figure(line.daily![point.at])}</span> : null}
            </h3>
            <DaysChart days={days} height="3rem" label={`${line.name}: a day`} point={point} say={(at) => `${dateWords(days[at])}: ${figure(line.daily![at])}`} top={top} values={line.daily!} />
          </div>
        ))}
      </div>
      <Reading onClear="Every day" point={point} say={(at) => `${dateWords(days[at])}.`}>
        {share ? 'How much of each day they were online' : 'How many different residents came on each day'}, UTC, up to {share ? shareWords(top) : top}, over {count(days.length, 'day')}.
      </Reading>
    </Part>
  )
}
