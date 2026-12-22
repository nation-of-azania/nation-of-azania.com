'use client'

import type { ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { Finding } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { money } from '../maps/panels/shared'
import { Named, StanceTag } from './marks'
import { agoWords, count, dayWords, timeWords } from './words'

/** A town named, linked unless it's one with no file: gone from the map, or Azania's own. */
const Town = ({ name }: { name: string }) => <Named kind="town" name={name} />

const nationName = (name: string | null) => (name ? spoken(name) : 'no nation')

const ago = (days: number) => (days === 7 ? 'a week ago' : `${count(days, 'day')} ago`)
const down = (from: number, to: number) => `${Math.round((1 - to / from) * 100)}% down`

/** What a finding says, and what it rests on. */
function said(finding: Finding, now: number): { what: ReactNode; basis: ReactNode } {
  switch (finding.kind) {
    case 'gathering': {
      const { players, near, first, last, readings } = finding
      const when = first === last ? `at ${timeWords(first)}` : `from ${timeWords(first)} to ${timeWords(last)}`
      return {
        what: (
          <>
            {count(players.length, 'player')} of <Named kind="nation" name={finding.nation!} /> gathered near {spoken(near)}
          </>
        ),
        basis: (
          <>
            Seen {when} UTC, last {agoWords(last, now)}, in {count(readings, 'reading')}:{' '}
            {players.map((player, index) => (
              <span key={player}>
                {index ? (index === players.length - 1 ? ' and ' : ', ') : null}
                <Named kind="player" name={player} />
              </span>
            ))}
            .
          </>
        ),
      }
    }
    case 'founded':
      return { what: <><Town name={finding.town} /> is new on the map</>, basis: 'Not there yesterday.' }
    case 'fallen':
      return { what: <>{spoken(finding.town)} is gone from the map</>, basis: `There yesterday, a town of ${nationName(finding.nation)}.` }
    case 'moved':
      return {
        what: finding.to ? (
          <>
            <Town name={finding.town} /> joined <Named kind="nation" name={finding.to} />
          </>
        ) : (
          <>
            <Town name={finding.town} /> left {nationName(finding.from)}
          </>
        ),
        basis: finding.from ? `Yesterday it was a town of ${spoken(finding.from)}.` : 'Yesterday it was of no nation.',
      }
    case 'residents':
      return { what: <><Town name={finding.town} /> is down to {count(finding.to, 'resident')}</>, basis: `${down(finding.from, finding.to)} on the ${finding.from} it had ${ago(finding.days)}.` }
    case 'chunks':
      return { what: <><Town name={finding.town} /> gave up {count(finding.from - finding.to, 'chunk')}</>, basis: `${finding.to.toLocaleString('en-GB')} left of the ${finding.from.toLocaleString('en-GB')} it had ${ago(finding.days)}.` }
    case 'bank':
      return { what: <><Town name={finding.town} />’s bank is down to {money(finding.to)}</>, basis: `${down(finding.from, finding.to)} on the ${money(finding.from)} it held ${ago(finding.days)}.` }
    case 'mayor':
      return {
        what: <><Town name={finding.town} />’s mayor hasn’t been seen</>,
        basis: (
          <>
            {finding.seen === null ? <span className="[overflow-wrap:anywhere]">{finding.player}</span> : <Named kind="player" name={finding.player} />}{' '}
            {finding.seen === null ? `not seen on the map once in ${count(finding.days, 'day')} of the record.` : `last seen on the map on ${dayWords(finding.seen)}, ${count(finding.days, 'day')} ago.`}
          </>
        ),
      }
    case 'quiet':
      return {
        what: <><Named kind="player" name={finding.player} /> has stopped turning up</>,
        basis: `Seen in ${count(finding.readings, 'reading')}, and not once since ${dayWords(finding.seen)}.`,
      }
  }
}

/** The findings, as ranked. `of` is the file they're listed in, whose nation needn't be said again. */
export function Findings({ findings, now, of, className }: { findings: Finding[]; now: number; of?: 'file'; className?: string }) {
  return (
    <ul className={cn('divide-y divide-sand-300/70', className)}>
      {findings.map((finding, index) => {
        const { what, basis } = said(finding, now)
        // The nation in question, where the sentence hasn't named it.
        const nation = of || finding.kind === 'gathering' || finding.kind === 'fallen' || finding.kind === 'moved' ? null : finding.nation
        return (
          <li className="py-3" data-kind={finding.kind} key={`${finding.kind}-${'town' in finding ? finding.town : ''}-${'player' in finding ? finding.player : ''}-${index}`}>
            <p className={cn('text-[17px] font-semibold leading-snug text-ink-900', finding.kind === 'gathering' && 'gs-alarm')}>{what}</p>
            <p className="mt-0.5 text-[15px] leading-snug text-ink-700">
              {basis}
              {nation ? (
                <>
                  {' '}
                  {finding.kind === 'quiet' ? 'Of' : 'A town of'} <Named kind="nation" name={nation} />.
                </>
              ) : null}
            </p>
            {finding.stance ? (
              <p className="mt-1 text-[14px]">
                <StanceTag stance={finding.stance} />
              </p>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
