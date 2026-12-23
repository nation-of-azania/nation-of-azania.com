'use client'

import { useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { PlayerFile, Report } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { NATION_PAIRS, nationWeb, playerWeb, type Bond, type Web } from './figures'
import { LINK, Named } from './marks'
import { count } from './words'

/**
 * Who goes with whom, by one tie at a time (on at the same time, company, a
 * side in battle), as arcs: everyone on one line, in an
 * order that keeps the tied near each other, and a curve between each two.
 * Drawn as a net, some six hundred ties between a hundred and seventy
 * players are a ball of wool; this way every name can be read, and is a
 * link. So the briefing starts with the nations, and a nation opens onto
 * its players.
 */

const ROW = 30

function Arcs<T>({ web, bond, name, id, detail, start }: {
  web: Web<T>
  bond: Bond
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
              <button aria-label={`Show whom ${id(row)} is tied to`} aria-pressed={chosen === index} onClick={() => setChosen(chosen === index ? null : index)} type="button">
                <i />
              </button>
            </li>
          ))}
        </ul>
        <svg aria-hidden="true" data-bond={bond} height={rows.length * ROW} preserveAspectRatio="none" viewBox={`0 0 100 ${rows.length * ROW}`}>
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

const BONDS: Record<Bond, { chip: string; lead: string; pairs: string; is: string; caveat: string; thicker: string }> = {
  online: { chip: 'On at the same time', lead: 'Which nations’ players are on at the same time.', pairs: 'often on at the same time', is: 'is often on with', caveat: 'Often on at the same time means more than their usual hours and days would have it by chance. It says nothing of where anyone was.', thicker: 'readings' },
  company: { chip: 'Company', lead: 'Which nations’ players keep company.', pairs: 'that keep company', is: 'keeps company with', caveat: 'Worked out from the map: near each other more than once, calmly, or moving on together. Near isn’t always together.', thicker: 'meetings' },
  beside: { chip: 'Same side', lead: 'Which nations’ players fight on the same side.', pairs: 'that fight on the same side', is: 'fights beside', caveat: 'From the battle record: three battles or more on the same side.', thicker: 'battles' },
  against: { chip: 'Opposite sides', lead: 'Which nations’ players fight on opposite sides.', pairs: 'that fight on opposite sides', is: 'fights against', caveat: 'From the battle record: three battles or more on opposite sides.', thicker: 'battles' },
}
const ALL: Bond[] = ['online', 'company', 'beside', 'against']
const hasBond = (player: PlayerFile, bond: Bond) =>
  bond === 'online' ? Boolean(player.peers?.length) : player.with.some((tie) => (bond === 'company' ? (tie.as ?? bond) === bond : (tie[bond] ?? 0) >= 3))
const bondsOf = (players: PlayerFile[]) => ALL.filter((bond) => players.some((player) => hasBond(player, bond)))

/** Which tie is drawn, of those there are. */
function Bonds({ bonds, bond, onPick }: { bonds: Bond[]; bond: Bond; onPick: (bond: Bond) => void }) {
  if (bonds.length < 2) return null
  return (
    <div aria-label="Tied by" className="mb-4 flex flex-wrap gap-2" role="group">
      {bonds.map((one) => (
        <button aria-pressed={one === bond} className="gs-filter" key={one} onClick={() => onPick(one)} type="button">
          {BONDS[one].chip}
        </button>
      ))}
    </div>
  )
}

/** The players of a nation, and those from elsewhere tied to them, by whichever tie is chosen. */
export function PlayersWeb({ report, players }: { report: Report; players: PlayerFile[] }) {
  const bonds = useMemo(() => bondsOf(players), [players])
  const [chosen, setChosen] = useState<Bond | null>(null)
  const bond = chosen ?? bonds[0] ?? 'online'
  return (
    <>
      <Bonds bond={bond} bonds={bonds} onPick={setChosen} />
      <PlayerArcs bond={bond} key={bond} players={players} report={report} />
    </>
  )
}

function PlayerArcs({ report, players, bond }: { report: Report; players: PlayerFile[]; bond: Bond }) {
  const web = useMemo(() => playerWeb(report, players, bond), [report, players, bond])
  const { pairs, is, caveat, thicker } = BONDS[bond]
  if (!web.ties.length) return <p className="text-[15px] text-ink-700">No two of its players are tied so, as far as anyone can tell.</p>
  const pairOf = (a: string, b: string) => web.pairs.find((pair) => (pair.a.name === a && pair.b.name === b) || (pair.a.name === b && pair.b.name === a))!
  return (
    <Arcs
      bond={bond}
      detail={({ player }, tied) => (
        <>
          <Lead>
            <Named kind="player" name={player.name} /> {is} {count(tied.length, 'of these', 'of these')}.
          </Lead>
          <ul className="gs-arcs-tied">
            {tied.map(({ row }) => (
              <li key={row.player.name}>
                <Named kind="player" name={row.player.name} />
                <span className="text-[14px] text-ink-500"> {pairOf(player.name, row.player.name).words}</span>
              </li>
            ))}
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
          <Lead>
            {count(web.ties.length, 'pair')} {pairs}.
          </Lead>
          <Small>{caveat}</Small>
          <Small>
            A curve joins each two, thicker for more {thicker}. Choose a dot for one player’s.{web.least > 1 && web.rows.some((row) => row.from) ? ' Those from elsewhere are here if they’re tied to two or more.' : ''}
          </Small>
        </>
      }
      web={web}
    />
  )
}

/** The briefing's: the nations, or the players of the one chosen. Never Azania's own. */
export function DashboardWeb({ report }: { report: Report }) {
  const abroad = useMemo(() => report.players.filter((player) => !player.ours), [report])
  const bonds = useMemo(() => bondsOf(abroad), [abroad])
  const [bond, setBond] = useState<Bond>(bonds[0] ?? 'online')
  const [nation, setNation] = useState('')
  const web = useMemo(() => nationWeb(report, bond), [report, bond])
  const names = useMemo(() => {
    const tied = new Set(abroad.filter((player) => hasBond(player, bond)).map((player) => player.nation))
    return report.nations.filter((one) => !one.ours && (tied.has(one.name) || one.name === nation)).map((one) => one.name).sort((a, b) => a.localeCompare(b))
  }, [report, abroad, bond, nation])
  const players = useMemo(() => abroad.filter((player) => player.nation === nation), [abroad, nation])
  const { lead, caveat } = BONDS[bond]
  return (
    <div>
      <Bonds bond={bond} bonds={bonds} onPick={setBond} />
      <label className="inline-flex flex-wrap items-center gap-2 text-[15px] text-ink-700">
        Show
        <select className="gs-select" onChange={(event) => setNation(event.target.value)} value={nation}>
          {web.rows.length ? <option value="">nation by nation</option> : <option value="">choose a nation</option>}
          {names.map((name) => (
            <option key={name} value={name}>
              the players of {spoken(name)}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-4">
        {nation ? (
          <PlayerArcs bond={bond} key={`${nation} ${bond}`} players={players} report={report} />
        ) : web.rows.length ? (
          <Arcs
            bond={bond}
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
            key={bond}
            name={(row) => <Named kind="nation" name={row.nation} />}
            start={
              <>
                <Lead>{lead}</Lead>
                <Small>{caveat}</Small>
                <Small>A curve joins two nations with {bond === 'online' ? `${NATION_PAIRS} such pairs of players or more` : 'such a pair of players'}, thicker for more. Choose a dot for one nation’s.</Small>
              </>
            }
            web={web}
          />
        ) : null}
      </div>
    </div>
  )
}

/** Whether there's anything to draw. */
export const hasWeb = (players: PlayerFile[]) => bondsOf(players).length > 0
