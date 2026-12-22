'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

import type { Clearance } from '@/access/govsec'
import { cn } from '@/blocks/components/shared'
import { BedrockMark } from '@/components/site/BedrockMark'
import type { Report } from '@/govsec/report'
import { worldSlug } from '@/maps/abroad'
import { spoken } from '@/maps/data'
import { RULES } from '@/maps/battle'
import { isBedrockName } from '@/maps/players'
import { abroadHref, nationHref } from '@/maps/url'

import { AzeegleWordmark } from '../azeegle/Wordmark'
import { useHydrated } from '../maps/hooks'
import { NationView, PlayerView, Standing, TownView } from './files'
import { Finder } from './Finder'
import { Findings } from './Finding'
import { Face, LINK, nameOf, Named, SessionBar, sessionWords, strengthAt, SureMark } from './marks'
import { agoWords, count, hashOf, hourWords, inWords, listed, nationIn, playerIn, sessionNow, subjectOf, townIn, type Subject } from './words'

import './govsec.css'

/**
 * Azeegle GovSec's page: the briefing, who usually turns up at the battle
 * sessions, and everyone's file. The whole report comes with the page, so
 * a file opens at once and asks nothing of the server; which one is open is
 * in the address after the #, which is never sent to it.
 *
 * The voice is the company's, and stays out of the way: the sentences about
 * players say what was seen and nothing else.
 */

const subscribeHash = (callback: () => void) => {
  window.addEventListener('hashchange', callback)
  window.addEventListener('popstate', callback)
  return () => {
    window.removeEventListener('hashchange', callback)
    window.removeEventListener('popstate', callback)
  }
}
const useHash = () =>
  useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => '',
  )

/** The clock, from the server's first and by the half minute from then on. */
function useNow(first: number): number {
  const [now, setNow] = useState(first)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/** The map with GovSec open. Loaded whole, so that nothing of this page is kept once it's left. */
const MAP = '/maps#govsec'

const PILL = 'inline-flex min-h-11 items-center rounded-full px-5 font-azeegle text-[1.0625rem] font-medium transition-colors focus-visible:outline-saffron-500'
const H2 = 'font-azeegle text-[1.75rem] font-medium leading-tight tracking-[-0.01em] text-ink-900'

export function Desk({ report, clearance, at }: { report: Report | null; clearance: Clearance; at: number }) {
  const now = useNow(at)
  const subject = subjectOf(useHash())
  const heading = useRef<HTMLHeadingElement>(null)
  const open = subject ? hashOf(subject) : null
  // A file opened, or left, starts at its top, with the reader at its name.
  const opened = useRef<string | null>(null)
  useEffect(() => {
    if (opened.current === open) return
    opened.current = open
    window.scrollTo({ top: 0 })
    if (open) heading.current?.focus({ preventScroll: true })
  }, [open])

  return (
    <div className="gs-page flex min-h-screen flex-col bg-sand-50 text-ink-900">
      <header className="gs-head">
        <div className="mx-auto max-w-6xl px-5 pb-6 pt-5 md:px-8 md:pb-8 md:pt-7">
          <div className="flex items-center justify-between gap-4">
            <a className="text-azeegle-sea focus-visible:outline-saffron-500" href="#">
              <AzeegleWordmark className="h-7 w-auto md:h-8" product="GovSec" productClassName="text-ink-700" />
            </a>
            <a className="font-semibold text-ink-900 hover:text-sea-700 hover:underline focus-visible:outline-saffron-500" href={MAP}>
              Open the map
            </a>
          </div>
          {report && !subject ? <NextSession now={now} report={report} /> : null}
          {report ? (
            <div className="mt-5 max-w-xl">
              <Finder onPick={(picked) => (window.location.hash = hashOf(picked))} report={report} />
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-7 md:px-8 md:pt-9">
        {!report ? <NotYet /> : subject ? <File heading={heading} key={open} now={now} report={report} subject={subject} /> : <Briefing now={now} report={report} />}
      </main>

      <footer className="border-t border-sand-300 bg-sand-100 text-[15px] text-ink-700">
        <div className="mx-auto max-w-6xl space-y-3 px-5 py-8 leading-relaxed md:px-8">
          {report ? (
            <p className="max-w-3xl">
              The report rests on {count(report.readings, 'reading')} of the Rulercraft map over {count(report.days, 'day')}, and is worked out again every few hours. Players hidden from the map aren’t
              seen, and short trips are missed. Azania’s own residents are left out on purpose.
              {clearance.nations ? ` You’re cleared for ${listed(clearance.nations.map(spoken))}, so nothing about anyone else is here.` : null}
            </p>
          ) : null}
          <p className="max-w-3xl">We are not a secret department. We simply weren’t given a sign.</p>
          <p className="max-w-3xl border-t border-sand-300 pt-3 text-[14px] text-ink-500">
            Azeegle is a fictional company from the Nation of Azania, a Minecraft nation on the Rulercraft server. Everything here is about characters in the game, not the people who play them.
          </p>
        </div>
      </footer>
    </div>
  )
}

/** The next battle session, by the server's clock and, where it differs, the reader's own. */
function NextSession({ now, report }: { now: number; report: Report }) {
  const hydrated = useHydrated()
  const { on, start, end, hour } = sessionNow(now)
  const own = hydrated ? new Date(start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : null
  const strongest = strengthAt(report, hour).rows.slice(0, 3)
  return (
    <div className="mt-7 md:mt-9">
      <h1 className="text-balance font-azeegle text-[2rem] font-semibold leading-[1.05] tracking-[-0.015em] text-ink-900 md:text-[2.75rem]">
        {on ? `A battle session is on, for ${inWords(end - now)} more.` : `The next battle session is in ${inWords(start - now)}.`}
      </h1>
      <p className="mt-2 text-[17px] text-ink-700">
        {on ? 'It began' : 'It starts'} at {hourWords(hour)} server time{own && own !== hourWords(hour) ? `, ${own} yours` : ''}.
        {strongest.length > 1 ? ` ${strongest[0].session.sure === 'low' ? 'So far, most seen' : 'Usually most on'} ${on ? 'now' : 'then'}: ${listed(strongest.map(({ nation }) => spoken(nation.name)))}.` : ''}
      </p>
    </div>
  )
}

function NotYet() {
  return (
    <div className="max-w-xl">
      <h1 className={H2}>There’s no report yet.</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-ink-700">
        GovSec is still taking its first readings of the map. The first report comes within a few hours, and will be short on certainty for a week or so. Come back then.
      </p>
    </div>
  )
}

const FIRST = 7

function Briefing({ report, now }: { report: Report; now: number }) {
  const [first, rest] = [report.findings.slice(0, FIRST), report.findings.slice(FIRST)]
  return (
    <>
      <p className="text-[15px] text-ink-700">
        Worked out {agoWords(report.at, now)}, from {count(report.days, 'day')} of readings.
      </p>
      {report.days < 4 ? (
        <p className="gs-young mt-4 max-w-3xl px-4 py-3 text-[16px] leading-snug text-ink-900">
          The record is {report.days ? `${count(report.days, 'day')} old` : 'empty so far'}. Take everything here as a first impression.
        </p>
      ) : null}
      <div className="mt-6 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
        <section aria-labelledby="gs-changed">
          <h2 className={H2} id="gs-changed">
            What changed
          </h2>
          {first.length ? (
            <>
              <Findings className="mt-2" findings={first} now={now} of={report.nations.length === 1 ? 'file' : undefined} />
              {rest.length ? (
                <details className="gs-more border-t border-sand-300/70 pt-3">
                  <summary>The other {rest.length}, less pressing</summary>
                  <Findings className="mt-2" findings={rest} now={now} of={report.nations.length === 1 ? 'file' : undefined} />
                </details>
              ) : null}
            </>
          ) : (
            <p className="mt-3 max-w-md text-[17px] leading-relaxed text-ink-700">Nothing worth your time. We looked twice, and billed for it once.</p>
          )}
        </section>
        <Turnout now={now} report={report} />
      </div>
    </>
  )
}

/** Who turns up at a battle session, nation by nation, the strongest first: the next session's unless another is chosen. */
function Turnout({ report, now }: { report: Report; now: number }) {
  const next = sessionNow(now).hour
  const [chosen, setChosen] = useState<number | null>(null)
  const [all, setAll] = useState(false)
  const hour = chosen ?? next
  const { rows, absent } = strengthAt(report, hour)
  const read = report.nations.flatMap((nation) => nation.sessions).find((session) => session.hour === hour)
  const top = Math.max(1, ...rows.map(({ session }) => session.most))
  const shown = all ? rows : rows.slice(0, 12)
  return (
    <section aria-labelledby="gs-turnout" className="lg:order-none">
      <h2 className={H2} id="gs-turnout">
        Who usually turns up
      </h2>
      <div aria-label="Battle session, server time" className="gs-tabs mt-4" role="group">
        {RULES.sessionHours.map((one) => (
          <button aria-pressed={one === hour} key={one} onClick={() => setChosen(one)} type="button">
            {hourWords(one)}
            {one === next ? <span className="ml-1.5 text-[13px] font-normal">next</span> : null}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[14px] text-ink-500">Server time. How many of a nation were on the map during the session.</p>
      {!read ? (
        <p className="mt-4 text-[16px] text-ink-700">Nobody has looked at that session yet.</p>
      ) : (
        <>
          {rows.length ? (
            <ol className="mt-3 space-y-2.5">
              {shown.map(({ nation, session }) => (
                <li key={nation.name}>
                  <span className="flex items-baseline justify-between gap-3 text-[16px]">
                    <Named className="min-w-0 truncate" kind="nation" name={nation.name} />
                    <span className="shrink-0 tabular-nums text-ink-700">
                      {sessionWords(session)}
                    </span>
                  </span>
                  <SessionBar session={session} top={top} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-4 text-[16px] text-ink-700">Nobody has been seen at it.</p>
          )}
          {rows.length > shown.length ? (
            <button className={cn(LINK, 'mt-3 min-h-8 text-[15px]')} onClick={() => setAll(true)} type="button">
              The other {rows.length - shown.length}
            </button>
          ) : null}
          {rows.length && absent ? <p className="mt-3 text-[14px] text-ink-500">Nobody seen from {count(absent, 'other nation')}.</p> : null}
          <SureMark className="mt-3" days={read.days} readings={read.readings} sure={read.sure} />
        </>
      )}
    </section>
  )
}

function File({ subject, report, now, heading }: { subject: Subject; report: Report; now: number; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const player = subject.kind === 'player' ? playerIn(report, subject.name) : null
  const town = subject.kind === 'town' ? townIn(report, subject.name) : null
  const nation = subject.kind === 'nation' ? nationIn(report, subject.name) : null
  const found = player ?? town ?? nation
  const title = found ? { kind: subject.kind, name: found.name } : subject
  const map = (href: string, words: ReactNode) => (
    <a className={cn(PILL, 'bg-sea-700 text-sand-50 hover:bg-sea-900')} href={href}>
      {words}
    </a>
  )
  return (
    <article className="max-w-4xl">
      <a className={cn(LINK, 'text-[15px]')} href="#">
        Back to the briefing
      </a>
      <div className="mt-4 flex items-center gap-4">
        {player ? <Face name={player.name} px={48} /> : null}
        <div className="min-w-0">
          <h1 className="font-azeegle text-[2rem] font-semibold leading-tight tracking-[-0.01em] text-ink-900 outline-none [overflow-wrap:anywhere] md:text-[2.5rem]" ref={heading} tabIndex={-1}>
            {nameOf(title)}
            {subject.kind === 'player' && isBedrockName(title.name) ? <BedrockMark style={{ fontSize: '0.6em' }} /> : null}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[16px] text-ink-700">
            <Standing report={report} subject={subject} />
          </p>
        </div>
      </div>
      <div className="mt-6">
        {player ? (
          <PlayerView now={now} onMap={map(`${MAP}/${hashOf(title)}`, 'Show on the map')} player={player} report={report} />
        ) : town ? (
          <>
            <TownView now={now} report={report} town={town} />
            <div className="mt-8">{map(abroadHref(worldSlug(town.name)), 'Open it on the map')}</div>
          </>
        ) : nation ? (
          <>
            <NationView nation={nation} now={now} report={report} />
            <div className="mt-8">{map(nationHref(worldSlug(nation.name)), 'Open it on the map')}</div>
          </>
        ) : (
          <p className="max-w-xl text-[17px] leading-relaxed text-ink-700">
            There’s no file by that name that you can read. {subject.kind === 'player' ? 'They may not have been seen on the map, or be a resident of Azania, whom GovSec leaves alone.' : 'It may be gone from the map, one of Azania’s own, or outside your clearance.'}
          </p>
        )}
      </div>
    </article>
  )
}
