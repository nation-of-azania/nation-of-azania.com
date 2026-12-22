'use client'

import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { sureOf, type NationFile, type PlayerFile, type Report, type TownFile } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { money } from '../maps/panels/shared'
import { Findings } from './Finding'
import { HourStrip, Named, Sessions, StanceTag, SureMark } from './marks'
import { agoWords, count, dayWords, isAbout, peakOf, quietOf, same, sessionNow, spanWords, type Subject } from './words'

/**
 * The files: a player's, a town's and a nation's, each what GovSec made of
 * the readings, on /govsec and in the map's panel (`brief`, a section of
 * the map's own page on the same thing, which has said the rest).
 */

type Shown = { report: Report; now: number; brief?: boolean }

export function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('gs-section', className)}>
      <h3 className="font-display text-lg font-medium leading-tight text-sea-900">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  )
}

const About = ({ report, now, subject }: { report: Report; now: number; subject: Subject }) => {
  const findings = report.findings.filter((finding) => isAbout(finding, subject))
  if (!findings.length) return null
  return (
    <Section title="What changed">
      <Findings className="-mt-2" findings={findings} now={now} of="file" />
    </Section>
  )
}

const placeWords = ({ town, near }: { town: string | null; near: string | null }) => (town ? spoken(town) : near ? `open country near ${spoken(near)}` : 'open country')

/** Where and when a player is usually seen, in a sentence that is as sure as its readings. */
export function usually(player: PlayerFile): string {
  const [place] = player.places
  const peak = peakOf(player.hours)
  if (!place) return 'Not seen often enough to say where.'
  const where = `${place.town ? 'at' : 'in'} ${placeWords(place)}`
  if (player.sure === 'low') return `Seen ${where}, but only ${count(player.readings, 'time')}. It may mean nothing.`
  return `Usually ${where}${peak ? `, mostly from ${spanWords(peak)} UTC` : ''}.`
}

export function PlayerView({ player, report, now, brief, onMap }: Shown & { player: PlayerFile; onMap?: ReactNode }) {
  const rest = 1 - player.places.reduce((sum, place) => sum + place.share, 0)
  return (
    <div className="gs-file" data-sure={player.sure}>
      <div>
        <p className="gs-verdict text-pretty text-[17px] leading-snug text-ink-900">{usually(player)}</p>
        <SureMark className="mt-1.5" days={player.days} readings={player.readings} sure={player.sure} />
        <p className="mt-1 text-[15px] text-ink-700">
          Last seen on the map {agoWords(player.seen, now)}
          {now - player.seen > 36 * 3_600_000 ? `, on ${dayWords(player.seen)}` : ''}
          {player.at ? <span className="text-ink-500 tabular-nums">, at X {player.at[0]} Z {player.at[1]}</span> : null}.
        </p>
        {onMap ? <div className="mt-3">{onMap}</div> : null}
      </div>
      <Section title="Where">
        <ul className="space-y-2.5">
          {player.places.map((place) => (
            <li key={place.at.join()}>
              <span className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="min-w-0 text-ink-900">
                  {place.town ? <PlaceName name={place.town} report={report} /> : <span className="inline-block first-letter:uppercase">{placeWords(place)}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-ink-700">{Math.round(place.share * 100)}%</span>
              </span>
              <span aria-hidden="true" className="gs-session" data-sure={player.sure}>
                <i style={{ width: `${place.share * 100}%` }} />
              </span>
              <span className="mt-0.5 block text-[13px] tabular-nums text-ink-500">
                {count(place.readings, 'reading')}, X {place.at[0]} Z {place.at[1]}
              </span>
            </li>
          ))}
        </ul>
        {rest >= 0.05 ? <p className="mt-2 text-[13px] text-ink-500">Elsewhere in the other {Math.round(rest * 100)}%.</p> : null}
      </Section>
      <Section title="When">
        <HourStrip hours={player.hours} now={now} sure={player.sure} unit="share">
          UTC. How much of the time they were on the map, hour by hour.
        </HourStrip>
      </Section>
      <Section title="Seen with">
        {player.with.length ? (
          <ul className="space-y-1.5">
            {player.with.map((other) => (
              <li className="text-[15px]" key={other.name}>
                <Named kind="player" name={other.name} />
                <span className="text-[14px] text-ink-500">
                  {' '}
                  {other.nation ? `of ${spoken(other.nation)}, ` : ''}
                  {count(other.readings, 'reading')} over {count(other.days, 'day')}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-ink-500">Nobody often enough to name.</p>
        )}
      </Section>
      {brief ? null : <About now={now} report={report} subject={{ kind: 'player', name: player.name }} />}
    </div>
  )
}

/** A town where somebody was seen, linked if there's a file of it: Azania's own towns, and those outside the reader's clearance, have none. */
const PlaceName = ({ name, report }: { name: string; report: Report }) =>
  report.towns.some((town) => same(town.name, name)) ? <Named kind="town" name={name} /> : <>{spoken(name)}</>

/** When a town or a nation has the most and the fewest of its people on the map. */
function When({ hours, report, now, whose, small }: { hours: (number | null)[]; report: Report; now: number; whose: string; small?: boolean }) {
  const sure = sureOf(report.readings, report.days)
  const quiet = quietOf(hours)
  const peak = peakOf(hours)
  const top = Math.max(0, ...hours.map((value) => value ?? 0))
  if (!top)
    return (
      <>
        <p className="text-[15px] text-ink-900">
          {report.readings ? `None of its residents has been seen on the map in ${count(report.days, 'day')}.` : 'Nobody has looked yet.'}
        </p>
        <SureMark className="mt-1" days={report.days} readings={report.readings} sure={sure} />
      </>
    )
  return (
    <>
      <p className="gs-verdict text-pretty text-[17px] leading-snug text-ink-900">
        {sure === 'low' ? 'So far, ' : ''}
        {quiet ? `${sure === 'low' ? 'next' : 'Next'} to nobody from ${spanWords(quiet)} UTC` : `${sure === 'low' ? 'somebody' : 'Somebody'} seen at most hours`}
        {peak ? `; the most from ${spanWords(peak)}` : ''}.
      </p>
      <SureMark className="mb-3 mt-1.5" days={report.days} readings={report.readings} sure={sure} />
      <HourStrip hours={hours} now={now} sure={sure} unit="people">
        {small ? 'UTC.' : `UTC. How many of ${whose} residents were on the map, on average.`}
      </HourStrip>
    </>
  )
}

const residentsOf = (report: Report, town: string) => report.players.filter((player) => same(player.town, town))

/** Players as rows: the name, where they're from if it isn't said already, and when last seen. */
export function PlayerRows({ players, now, from }: { players: PlayerFile[]; now: number; from?: 'town' }) {
  return (
    <ul className="divide-y divide-sand-300/60">
      {players.map((player) => (
        <li className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-[15px]" key={player.name}>
          <span className="min-w-0">
            <Named kind="player" name={player.name} />
            {' '}
            {player.mayor ? <span className="ml-0.5 text-[14px] text-ink-500">mayor{from && player.town ? ` of ${spoken(player.town)}` : ''}</span> : from && player.town ? <span className="ml-0.5 text-[14px] text-ink-500">of {spoken(player.town)}</span> : null}
          </span>
          <span className={cn('text-[14px] text-ink-500', player.sure === 'low' && 'italic')}>seen {agoWords(player.seen, now)}</span>
        </li>
      ))}
    </ul>
  )
}

function Mayor({ town, report, now }: { town: TownFile; report: Report; now: number }) {
  if (!town.ruler) return <p className="text-[15px] text-ink-700">It has no mayor on record.</p>
  const known = report.players.some((player) => same(player.name, town.ruler))
  return (
    <p className="text-[15px] leading-snug text-ink-700">
      Its mayor, {known ? <Named kind="player" name={town.ruler} /> : <span className="[overflow-wrap:anywhere]">{town.ruler}</span>},{' '}
      {town.rulerSeen === null ? `hasn’t been seen on the map in ${count(report.days, 'day')} of readings.` : `was last seen on the map ${agoWords(town.rulerSeen, now)}.`}
    </p>
  )
}

export function TownView({ town, report, now, brief }: Shown & { town: TownFile }) {
  const residents = residentsOf(report, town.name)
  const next = sessionNow(now).hour
  return (
    <div className="gs-file">
      <div>
        <When hours={town.hours} now={now} report={report} small={brief} whose="its" />
        <div className="mt-2">
          <Mayor now={now} report={report} town={town} />
        </div>
        {brief ? null : (
          <p className="mt-1 text-[15px] text-ink-700">
            {count(town.residents, 'resident')}, {count(town.chunks, 'chunk')}, {town.bank === null ? 'bank not shown' : `${money(town.bank)} in the bank`}.
          </p>
        )}
      </div>
      {town.sessions ? (
        <Section title="At the battle sessions">
          <Sessions next={next} sessions={town.sessions} />
        </Section>
      ) : null}
      {residents.length ? (
        <Section title="Its residents, as seen">
          <PlayerRows now={now} players={residents} />
        </Section>
      ) : null}
      <Section title="Visitors">
        {town.visitors.length ? (
          <ul className="divide-y divide-sand-300/60">
            {town.visitors.map((visitor) => (
              <li className="py-1.5 text-[15px]" key={visitor.name}>
                <Named kind="player" name={visitor.name} />
                <span className="text-[14px] text-ink-500">
                  {' '}
                  {visitor.nation ? `of ${spoken(visitor.nation)}` : 'of no nation'}, {count(visitor.readings, 'reading')} over {count(visitor.days, 'day')}, last {agoWords(visitor.last, now)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-ink-500">Nobody from elsewhere seen in its claims.</p>
        )}
      </Section>
      {brief ? null : <About now={now} report={report} subject={{ kind: 'town', name: town.name }} />}
    </div>
  )
}

export function NationView({ nation, report, now, brief }: Shown & { nation: NationFile }) {
  const players = report.players.filter((player) => same(player.nation, nation.name))
  const towns = report.towns.filter((town) => same(town.nation, nation.name)).sort((a, b) => b.residents - a.residents)
  return (
    <div className="gs-file">
      <Section className="gs-first" title="At the battle sessions">
        <Sessions next={sessionNow(now).hour} sessions={nation.sessions} />
      </Section>
      <Section title="Through the day">
        <When hours={nation.hours} now={now} report={report} small={brief} whose="its" />
      </Section>
      <About now={now} report={report} subject={{ kind: 'nation', name: nation.name }} />
      {players.length ? (
        <Section title={`${count(players.length, 'player')} seen`}>
          <More of={players} show={brief ? 5 : 12}>
            {(some) => <PlayerRows from="town" now={now} players={some} />}
          </More>
        </Section>
      ) : null}
      {brief ? null : (
        <Section title="Its towns">
          <More of={towns} show={12}>
            {(some) => (
              <ul className="divide-y divide-sand-300/60">
                {some.map((town) => (
                  <li className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-[15px]" key={town.id}>
                    <Named kind="town" name={town.name} />
                    <span className="text-[14px] text-ink-500">
                      {count(town.residents, 'resident')}, mayor {town.rulerSeen === null ? 'not seen' : `seen ${agoWords(town.rulerSeen, now)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </More>
        </Section>
      )}
    </div>
  )
}

/** A long list's head, and the rest of it behind a native fold. */
function More<T>({ of, show, children }: { of: T[]; show: number; children: (some: T[]) => ReactNode }) {
  if (of.length <= show + 2) return children(of)
  return (
    <>
      {children(of.slice(0, show))}
      <details className="gs-more">
        <summary>The other {of.length - show}</summary>
        {children(of.slice(show))}
      </details>
    </>
  )
}

/** What a player, a town or a nation is, under its name: who they're of, and where Azania stands with it. */
export function Standing({ subject, report }: { subject: Subject; report: Report }) {
  const nationTag = (name: string | null) => <StanceTag stance={report.nations.find((nation) => same(nation.name, name))?.stance ?? null} />
  if (subject.kind === 'player') {
    const player = report.players.find((one) => same(one.name, subject.name))
    if (!player) return null
    if (!player.town) return <>Of no town</>
    return (
      <>
        <span>
          {player.mayor ? 'Mayor of ' : 'Of '}
          <Named kind="town" name={player.town} />
          {player.nation ? (
            <>
              , <Named kind="nation" name={player.nation} />
            </>
          ) : null}
        </span>
        {nationTag(player.nation)}
      </>
    )
  }
  if (subject.kind === 'town') {
    const town = report.towns.find((one) => same(one.name, subject.name))
    if (!town) return null
    return (
      <>
        <span>{town.nation ? <>Town of <Named kind="nation" name={town.nation} /></> : 'Town of no nation'}</span>
        {nationTag(town.nation)}
      </>
    )
  }
  const nation = report.nations.find((one) => same(one.name, subject.name))
  if (!nation) return null
  return (
    <>
      <span>
        {count(nation.towns, 'town')}, {count(nation.residents, 'resident')}
      </span>
      <StanceTag stance={nation.stance} />
    </>
  )
}
