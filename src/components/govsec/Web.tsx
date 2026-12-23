'use client'

import { useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { PlayerFile, Report } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { NATION_PAIRS, nationWeb, playerWeb, type Web } from './figures'
import { LINK, Named } from './marks'
import { count } from './words'

/**
 * Who's often on at the same time, as arcs: everyone on one line, in an
 * order that keeps the tied near each other, and a curve between each two.
 * Drawn as a net, some six hundred ties between a hundred and seventy
 * players are a ball of wool; this way every name can be read, and is a
 * link. So the briefing starts with the nations, and a nation opens onto
 * its players.
 */

const ROW = 30

function Arcs<T>({ web, name, id, detail, start }: {
  web: Web<T>
  /** A row's name, which opens its file. */
  name: (row: T) => ReactNode
  /** What a row is called, for its button. */
  id: (row: T) => string
  /** What's said of the row looked at: its ties, the strongest first. */
  detail: (row: T, tied: { row: T; weight: number }[]) => ReactNode
  /** Said over them. */
  start: ReactNode
}) {
  const [chosen, setChosen] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const at = over ?? chosen
  const { rows, ties } = web
  const near = new Set(at === null ? [] : ties.flatMap(({ a, b }) => (a === at ? [b] : b === at ? [a] : [])))
  const heaviest = Math.max(1, ...ties.map((tie) => tie.weight))
  const longest = Math.max(1, ...ties.map((tie) => Math.abs(tie.a - tie.b)))
  const tiedTo = (row: number) => ties.flatMap(({ a, b, weight }) => (a === row ? [{ row: rows[b], weight }] : b === row ? [{ row: rows[a], weight }] : [])).sort((one, other) => other.weight - one.weight)
  return (
    <>
    <div className="mb-4 max-w-2xl">{start}</div>
    <div className="gs-arcs">
      <div className="gs-arcs-chart" onPointerLeave={() => setOver(null)}>
        <ul>
          {rows.map((row, index) => (
            <li
              data-dim={at !== null && at !== index && !near.has(index) ? '' : undefined}
              data-on={at === index ? '' : undefined}
              key={id(row)}
              onPointerEnter={(event) => event.pointerType !== 'touch' && setOver(index)}
              style={{ height: ROW }}
            >
              <span className="min-w-0 truncate">{name(row)}</span>
              <button aria-label={`Show who ${id(row)} is often on with`} aria-pressed={chosen === index} onClick={() => setChosen(chosen === index ? null : index)} type="button">
                <i />
              </button>
            </li>
          ))}
        </ul>
        <svg aria-hidden="true" height={rows.length * ROW} preserveAspectRatio="none" viewBox={`0 0 100 ${rows.length * ROW}`}>
          {ties.map(({ a, b, weight }) => {
            const [from, to] = [Math.min(a, b), Math.max(a, b)].map((row) => (row + 0.5) * ROW)
            // As far out as it is long, by the square root, so that the short ones can be told apart too.
            const out = 128 * Math.sqrt(Math.abs(a - b) / longest)
            return (
              <path
                d={`M0 ${from}C${out.toFixed(1)} ${from} ${out.toFixed(1)} ${to} 0 ${to}`}
                data-state={at === null ? undefined : a === at || b === at ? 'on' : 'off'}
                key={`${a}-${b}`}
                strokeWidth={(1 + 3.5 * (weight / heaviest)).toFixed(1)}
              />
            )
          })}
        </svg>
      </div>
      {at === null ? null : <div className="gs-arcs-detail">{detail(rows[at], tiedTo(at))}</div>}
    </div>
    </>
  )
}

const Lead = ({ children }: { children: ReactNode }) => <p className="text-[17px] font-semibold leading-snug text-ink-900">{children}</p>
const Small = ({ children }: { children: ReactNode }) => <p className="mt-2 text-[14px] leading-snug text-ink-500">{children}</p>

const CAVEAT = 'Often on at the same time means more than their usual hours and days would have it by chance. It says nothing of where anyone was.'

/** The players of a nation often on together, and those from elsewhere often on with two of them or more. */
export function PlayersWeb({ report, players }: { report: Report; players: PlayerFile[] }) {
  const web = useMemo(() => playerWeb(report, players), [report, players])
  if (!web.ties.length) return <p className="text-[15px] text-ink-700">No two of its players are on together often enough to tell.</p>
  const pairOf = (a: string, b: string) => web.pairs.find((pair) => (pair.a.name === a && pair.b.name === b) || (pair.a.name === b && pair.b.name === a))!
  return (
    <Arcs
      detail={({ player }, tied) => (
        <>
          <Lead>
            <Named kind="player" name={player.name} /> is often on with {count(tied.length, 'of these', 'of these')}.
          </Lead>
          <ul className="gs-arcs-tied">
            {tied.map(({ row }) => {
              const { readings, days, lift } = pairOf(player.name, row.player.name)
              return (
                <li key={row.player.name}>
                  <Named kind="player" name={row.player.name} />
                  <span className="text-[14px] text-ink-500">
                    {' '}
                    {lift} times as often as by chance, {count(readings, 'reading')} over {count(days, 'day')}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
      id={({ player }) => player.name}
      name={({ player, from }) => (
        <>
          <Named kind="player" name={player.name} />
          {from ? <span className="text-[13px] text-ink-500"> {player.nation ? spoken(player.nation) : 'no nation'}</span> : null}
        </>
      )}
      start={
        <>
          <Lead>{count(web.ties.length, 'pair')} often on at the same time.</Lead>
          <Small>{CAVEAT}</Small>
          <Small>A curve joins each two, thicker for more readings. Choose a dot for one player’s.{web.rows.some((row) => row.from) ? ' Those from elsewhere are here if they’re often on with two or more.' : ''}</Small>
        </>
      }
      web={web}
    />
  )
}

/** The briefing's: the nations, or the players of the one chosen. Never Azania's own. */
export function DashboardWeb({ report }: { report: Report }) {
  const [nation, setNation] = useState('')
  const web = useMemo(() => nationWeb(report), [report])
  const names = useMemo(() => {
    const withPeers = new Set(report.players.filter((player) => !player.ours && player.peers?.length).map((player) => player.nation))
    return report.nations.filter((one) => !one.ours && withPeers.has(one.name)).map((one) => one.name).sort((a, b) => a.localeCompare(b))
  }, [report])
  const players = useMemo(() => report.players.filter((player) => !player.ours && player.nation === nation), [report, nation])
  return (
    <div>
      <label className="inline-flex flex-wrap items-center gap-2 text-[15px] text-ink-700">
        Show
        <select className="gs-select" onChange={(event) => setNation(event.target.value)} value={nation}>
          {web.ties.length ? <option value="">nation by nation</option> : <option value="">choose a nation</option>}
          {names.map((name) => (
            <option key={name} value={name}>
              the players of {spoken(name)}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-4">
        {nation ? (
          <PlayersWeb key={nation} players={players} report={report} />
        ) : web.ties.length ? (
          <Arcs
            detail={(row, tied) => (
              <>
                <Lead>
                  <Named kind="nation" name={row.nation} />
                </Lead>
                <p className="mt-1 text-[15px] text-ink-700">
                  {row.own ? `${count(row.own, 'pair')} among its own players${tied.length ? ', and with those of:' : '.'}` : tied.length ? 'Pairs with the players of:' : null}
                </p>
                <ul className="gs-arcs-tied">
                  {tied.map((one) => (
                    <li key={one.row.nation}>
                      <Named kind="nation" name={one.row.nation} />
                      <span className="text-[14px] text-ink-500"> {count(one.weight, 'pair')}</span>
                    </li>
                  ))}
                </ul>
                <button className={cn(LINK, 'mt-2 min-h-8 text-[15px]')} onClick={() => setNation(row.nation)} type="button">
                  See its players
                </button>
              </>
            )}
            id={(row) => spoken(row.nation)}
            name={(row) => <Named kind="nation" name={row.nation} />}
            start={
              <>
                <Lead>Which nations’ players are on at the same time.</Lead>
                <Small>{CAVEAT}</Small>
                <Small>A curve joins two nations with {NATION_PAIRS} pairs of such players or more, thicker for more. Choose a dot for one nation’s.</Small>
              </>
            }
            web={web}
          />
        ) : null}
      </div>
    </div>
  )
}

/** Whether there's anything to draw: only those with a file and enough days have peers. */
export const hasWeb = (players: PlayerFile[]) => players.some((player) => player.peers?.length)
