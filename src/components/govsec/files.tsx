'use client'

import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { sureOf, type Basis, type NationFile, type PlayerFile, type Report, type TownFile } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { money } from '../maps/panels/shared'
import { Attended, DaysExplorer, Peers, PlayerDays, PlayerWeek, SessionHistory, Timeline, WeekExplorer } from './explore'
import { chartDays, countsOf } from './figures'
import { Findings } from './Finding'
import { Ground, GatheringRows, ROUTE_NOTE, RouteRows } from './Ground'
import { gatheringsOf, placeWords, tellsWays } from './places'
import { BattleRecord, WeekByDay } from './Record'
import { NationRelations } from './Relations'
import { facingsIn } from './sides'
import { HourStrip, LINK, Named, OursTag, Sessions, StanceTag, SureMark } from './marks'
import { Ties } from './Ties'
import { Trail } from './Trail'
import { agoWords, compareHash, count, dayWords, homeOf, isAbout, peakOf, playersOf, HOME, quietOf, same, sessionNow, spanWords, YOUNG_DAYS, type Subject } from './words'

/**
 * The files: a player's, a town's and a nation's, each what GovSec made of
 * the readings, on /govsec and in the map's panel (`brief`, a section of
 * the map's own page on the same thing, which has said the rest).
 *
 * When and where are two records, and each is said with its own evidence:
 * the hours from who was online, weeks of it, and the places from the map,
 * which is younger and has nobody who's hidden. The charts to look into
 * (./explore.tsx) are in the files alone, not in the map's sections; and the
 * sketches (./Sketch.tsx) are on /govsec alone, the map being its own.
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

/** When a player is mostly online, as sure as its readings. */
export function whenWords({ hours, online }: PlayerFile): string {
  const peak = peakOf(hours)
  if (online.sure === 'low' || !peak) return `Online in only ${count(online.readings, 'reading')} so far. It may mean nothing.`
  const span = spanWords(peak)
  return span === 'all day' ? 'Online at any time of day.' : `Mostly online from ${span} UTC.`
}

/** Where they're found on the map, by its own readings, or that it hasn't shown them. */
export function whereWords({ places, sure }: PlayerFile): string {
  const [place] = places
  if (!place) return 'Not seen on the map yet: hidden from it, or missed.'
  const where = `${place.town ? 'at' : 'in'} ${placeWords(place)}`
  if (sure === 'low') return `Seen ${where} ${place.readings === 1 ? 'once' : `${place.readings} times`} so far.`
  return `${place.share >= 0.5 ? 'Usually' : 'Most often'} ${where}.`
}

/** Both, each over what it rests on: the head of a player's file, and all of their card on the map (`small`). */
export function Verdict({ player, small }: { player: PlayerFile; small?: boolean }) {
  const line = (words: string, { sure, readings, days }: Basis, was: 'online' | 'on the map') => (
    <div>
      <p className={cn('text-pretty leading-snug', small ? 'text-[14px]' : 'text-[17px]', readings && sure !== 'low' ? 'text-ink-900' : 'text-ink-500', readings > 0 && sure === 'low' && 'italic')}>{words}</p>
      {readings ? <SureMark className="mt-0.5" days={days} readings={readings} sure={sure} was={was} /> : null}
    </div>
  )
  return (
    <div className={small ? 'space-y-1' : 'space-y-2.5'}>
      {line(whenWords(player), player.online, 'online')}
      {line(whereWords(player), player, 'on the map')}
    </div>
  )
}

/** Last online, and where the map last had them. */
function Last({ player, now }: { player: PlayerFile; now: number }) {
  const { seen, last } = player
  return (
    <p className="mt-2.5 text-[15px] text-ink-700">
      Last online {agoWords(seen, now)}
      {now - seen > 36 * 3_600_000 ? `, on ${dayWords(seen)}` : ''}.
      {last ? (
        <span className="text-ink-500 tabular-nums">
          {' '}
          {Math.abs(seen - last.ms) < 20 * 60_000 ? 'Then' : `Last on the map ${agoWords(last.ms, now)},`} at X {last.at[0]} Z {last.at[1]}.
        </span>
      ) : null}
    </p>
  )
}

export function PlayerView({ player, report, now, brief, onMap, trail }: Shown & {
  player: PlayerFile
  onMap?: ReactNode
  /** On the map, which draws the trail itself: what leads to it there, in the sketch's place. */
  trail?: ReactNode
}) {
  const rest = 1 - player.places.reduce((sum, place) => sum + place.share, 0)
  return (
    <div className="gs-file">
      <div>
        <Verdict player={player} />
        <Last now={now} player={player} />
        {onMap && player.places.length ? <div className="mt-3">{onMap}</div> : null}
      </div>
      <Section title="When">
        <HourStrip hours={player.hours} now={now} sure={player.online.sure} unit="share">
          UTC. How much of the time they were online, hour by hour.
        </HourStrip>
        {brief || player.week ? null : <WeekByDay name={player.name} now={now} />}
      </Section>
      {player.week && !brief ? (
        <Section className="gs-wide" title="Through the week">
          <PlayerWeek now={now} player={player} report={report} />
        </Section>
      ) : null}
      {player.daily && !brief && chartDays(report).length ? (
        <Section title="Day by day">
          <PlayerDays player={player} report={report} />
        </Section>
      ) : null}
      {player.attended?.length && !brief ? (
        <Section title="At the battle sessions">
          <Attended next={sessionNow(now).hour} player={player} />
        </Section>
      ) : null}
      {player.peers?.length && !brief ? (
        <Section title="Often online at the same time">
          <Peers player={player} />
        </Section>
      ) : null}
      {player.places.length ? (
        <Section title="Where">
          <ul className="space-y-2.5">
            {player.places.map((place) => (
              <li key={place.at.join()}>
                <span className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="min-w-0 text-ink-900">
                    {place.town ? <Named kind="town" name={place.town} /> : <span className="inline-block first-letter:uppercase">{placeWords(place)}</span>}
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
          <p className="mt-2 text-[13px] text-ink-500">
            Of the readings that had them on the map{rest >= 0.05 ? `; elsewhere in the other ${Math.round(rest * 100)}%` : ''}.
          </p>
        </Section>
      ) : null}
      {player.routes?.length ? (
        <Section title="Usual trips">
          <RouteRows routes={player.routes} />
          <p className="mt-2 text-[13px] text-ink-500">{ROUTE_NOTE}</p>
        </Section>
      ) : null}
      {player.trail ? (
        <Section className="gs-wide" title="The last three days">
          {trail ?? <Trail player={player} report={report} />}
        </Section>
      ) : tellsWays(report) && player.last ? (
        <Section title="The last three days">
          <p className="text-[15px] text-ink-500">Nothing to draw yet: it takes three places in the last three days.</p>
        </Section>
      ) : null}
      {player.places.length || player.with.length || player.fought ? (
        <Section className="gs-wide" title="Friends and opponents">
          <Ties player={player} told={tellsWays(report)} />
        </Section>
      ) : null}
      {brief ? null : (
        <Section title="Battle record">
          <BattleRecord name={player.name} now={now} />
        </Section>
      )}
      {brief ? null : <About now={now} report={report} subject={{ kind: 'player', name: player.name }} />}
    </div>
  )
}

/** The day in words: when next to nobody is on, and when the most are; null when nobody was at any hour. */
function dayOf(hours: (number | null)[]): string | null {
  const [quiet, peak] = [quietOf(hours), peakOf(hours)]
  if (!peak) return null
  // One stretch of the day and nothing else: said once, not from both ends.
  if (quiet && quiet[0] === (peak[1] + 1) % 24 && (quiet[1] + 1) % 24 === peak[0]) return `On from ${spanWords(peak)} UTC, and next to nobody otherwise`
  return `${quiet ? `Next to nobody on from ${spanWords(quiet)} UTC` : 'Somebody on at most hours'}; the most from ${spanWords(peak)}${quiet ? '' : ' UTC'}`
}

/** When a town or a nation has the most and the fewest of its people online. */
function When({ hours, report, now, whose, small }: { hours: (number | null)[]; report: Report; now: number; whose: string; small?: boolean }) {
  const { readings, days } = report.online
  const sure = sureOf(readings, days)
  const said = dayOf(hours)
  if (!said)
    return (
      <>
        <p className="text-[15px] text-ink-900">
          {readings ? `None of its residents has been online in ${count(days, 'day')} of the record.` : 'No reading yet.'}
        </p>
        <SureMark className="mt-1" days={days} readings={readings} sure={sure} />
      </>
    )
  return (
    <>
      <p className="text-pretty text-[17px] leading-snug text-ink-900">
        {sure === 'low' ? `So far: ${said}` : said}.
      </p>
      <SureMark className="mb-3 mt-1.5" days={days} readings={readings} sure={sure} />
      <HourStrip hours={hours} now={now} sure={sure} unit="people">
        {small ? 'UTC.' : `UTC. How many of ${whose} residents were online, on average.`}
      </HourStrip>
    </>
  )
}

const residentsOf = (report: Report, town: string) => report.players.filter((player) => same(player.town, town))

/** Players as rows: the name, where they're from if it isn't said already, and when last online. */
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
          <span className="text-[14px] text-ink-500">online {agoWords(player.seen, now)}</span>
        </li>
      ))}
    </ul>
  )
}

function Mayor({ town, report, now }: { town: TownFile; report: Report; now: number }) {
  if (!town.ruler) return <p className="text-[15px] text-ink-700">It has no mayor on record.</p>
  return (
    <p className="text-[15px] leading-snug text-ink-700">
      Its mayor, <Named kind="player" name={town.ruler} />,{' '}
      {town.rulerSeen === null ? `hasn’t been online in ${count(report.online.days, 'day')} of the record.` : `was last online ${agoWords(town.rulerSeen, now)}.`}
    </p>
  )
}

export function TownView({ town, report, now, brief }: Shown & { town: TownFile }) {
  const residents = residentsOf(report, town.name)
  const next = sessionNow(now).hour
  const daily = countsOf(town.daily)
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
      {daily && !brief && residents.length ? (
        <Section title="Day by day">
          <DaysExplorer daily={daily} players={residents} report={report} />
        </Section>
      ) : null}
      {!brief && residents.length ? (
        <Section className="gs-wide" title="Who’s on when">
          <Timeline now={now} players={residents} />
        </Section>
      ) : null}
      {residents.length ? (
        <Section title="Its residents, last online first">
          <PlayerRows now={now} players={residents} />
        </Section>
      ) : null}
      <Gathered now={now} report={report} town={town.name} />
      <Section title="Visitors">
        {town.visitors.length ? (
          <ul className="divide-y divide-sand-300/60">
            {town.visitors.map((visitor) => (
              <li className="py-1.5 text-[15px]" key={visitor.name}>
                <Named kind="player" name={visitor.name} />
                <span className="text-[14px] text-ink-500">
                  {' '}
                  {visitor.ours ? <OursTag /> : visitor.nation ? `of ${spoken(visitor.nation)}` : 'of no nation'}, {count(visitor.readings, 'reading')} over {count(visitor.days, 'day')}, last {agoWords(visitor.last, now)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-ink-500">Nobody from elsewhere seen in its claims{report.days < YOUNG_DAYS ? `, in ${count(report.days, 'day')} of the map` : ''}.</p>
        )}
      </Section>
      {brief ? null : <About now={now} report={report} subject={{ kind: 'town', name: town.name }} />}
    </div>
  )
}

/** Who gathers in a town, whoever they're of. */
function Gathered({ town, report, now }: { town: string; report: Report; now: number }) {
  const places = (report.gatherings ?? []).filter((place) => place.of === null && same(place.town, town))
  if (!places.length) return null
  return (
    <Section title="Gatherings here">
      <GatheringRows now={now} places={places} />
    </Section>
  )
}

/** Where a nation musters and the trips its players make: on a sketch in its file, as rows in the map's section. */
function Mustering({ nation, report, now, brief }: Shown & { nation: NationFile }) {
  const places = gatheringsOf(report, nation.ours ? HOME : nation.name)
  const routes = nation.routes ?? []
  if (!tellsWays(report)) return null
  if (!places.length && !routes.length)
    return brief ? null : (
      <Section title="Where it musters">
        <p className="text-[15px] text-ink-500">Nothing yet: it takes three of its players together in two readings, or a trip made three times by two of them.</p>
      </Section>
    )
  if (brief)
    return (
      <Section title="Where it musters">
        <GatheringRows now={now} places={places.slice(0, 3)} />
        {routes.length ? <div className="mt-3"><RouteRows routes={routes.slice(0, 3)} /></div> : null}
      </Section>
    )
  return (
    <>
      <Section className="gs-wide" title={places.length ? 'Where it musters' : 'Its usual trips'}>
        <Ground now={now} places={places} report={report} routes={routes} />
      </Section>
      {routes.length ? (
        <Section title={places.length ? 'Its usual trips' : 'The same in figures'}>
          <More of={routes} show={6}>
            {(some) => <RouteRows routes={some} top={routes[0].trips} />}
          </More>
        </Section>
      ) : null}
    </>
  )
}

export function NationView({ nation, report, now, brief }: Shown & { nation: NationFile }) {
  const players = playersOf(report, nation.ours ? HOME : nation.name)
  const daily = countsOf(nation.daily)
  const facings = facingsIn(report, nation.name)
  const towns = report.towns.filter((town) => (nation.ours ? town.ours : same(town.nation, nation.name))).sort((a, b) => b.residents - a.residents)
  return (
    <div className="gs-file">
      <Section className="gs-first" title="At the battle sessions">
        <Sessions next={sessionNow(now).hour} sessions={nation.sessions} />
        {brief ? null : <SessionHistory nation={nation} report={report} />}
        {brief || nation.ours || !nation.week ? null : (
          <a className={cn(LINK, 'mt-3 inline-flex min-h-8 items-center text-[15px]')} href={`#${compareHash({ kind: 'nation', names: [nation.name] })}`}>
            Compare it with others
          </a>
        )}
      </Section>
      <Section title="Through the day">
        <When hours={nation.hours} now={now} report={report} small={brief} whose="its" />
      </Section>
      {brief || !players.length ? null : (
        <Section className="gs-wide" title="Who’s on when">
          <Timeline now={now} players={players} />
        </Section>
      )}
      {nation.week && !brief ? (
        <Section title="Through the week">
          <WeekExplorer now={now} players={players} report={report} week={nation.week} />
        </Section>
      ) : null}
      {daily && !brief ? (
        <Section title="Day by day">
          <DaysExplorer daily={daily} players={players} report={report} />
        </Section>
      ) : null}
      {!brief && facings.length ? (
        <Section className="gs-wide" title="Friends and opponents">
          <NationRelations facings={facings} nation={nation.name} now={now} report={report} />
        </Section>
      ) : null}
      <Mustering brief={brief} nation={nation} now={now} report={report} />
      <About now={now} report={report} subject={{ kind: 'nation', name: nation.name }} />
      {players.length ? (
        <Section title={`${count(players.length, 'player')}, last online first`}>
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
                      {count(town.residents, 'resident')}, mayor {town.rulerSeen === null ? 'not on record' : `online ${agoWords(town.rulerSeen, now)}`}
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

/** Azania's own part, for a director: a roll-call of players and towns, the same file as any nation's, set in its own colour. */
export function HomeView({ report, now }: { report: Report; now: number }) {
  const nation = homeOf(report)
  const players = playersOf(report, HOME)
  if (nation) return <NationView nation={nation} now={now} report={report} />
  return players.length ? <PlayerRows from="town" now={now} players={players} /> : <p className="text-[16px] text-ink-700">None of Azania’s residents is on record yet.</p>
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
