'use client'

import { useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { Between, Report } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { LINK, Named, OursTag, SureMark } from './marks'
import { BATTLE, betweenAbroad, campsOf, COMPANY, facingsOf, friendsBetween, leanOf, roundOf, sureOfBattles, type Facing, type Lean } from './sides'
import { agoWords, count } from './words'

/**
 * Which nations fight together, which fight each other, and whose players
 * spend time together: the three questions as headings with their answers,
 * beside a picture of all the nations, where those who fight together stand
 * together. A nation chosen stands in the middle, those with it above and
 * those against it below, and its friends and opponents are told beside it,
 * as they are in its file. "On at the same time" says nothing of
 * any of it, and is in the players' files alone.
 */

type Shown = 'battle' | 'company'
const kindIn = (shown: Shown, one: Between): Exclude<Lean, null> | 'company' | null => (shown === 'company' ? (one.company ? 'company' : null) : leanOf(one))

/** Battles two were in, against each other to the left and side by side to the right of one line. Hollow: few battles, so little to go on. */
export function SidesBar({ beside, against, top }: { beside: number; against: number; top: number }) {
  const sure = sureOfBattles(beside + against)
  const part = (battles: number, side: 'beside' | 'against') => (
    <span data-side={side}>
      {battles ? <i data-sure={sure} style={{ width: `${(battles / top) * 100}%` }} /> : null}
      <b className={battles ? undefined : 'gs-none'}>{battles}</b>
    </span>
  )
  return (
    <span aria-hidden="true" className="gs-sides">
      {part(against, 'against')}
      {part(beside, 'beside')}
    </span>
  )
}

/** Which side of the line is which. */
export const SidesHead = ({ against, beside }: { against: string; beside: string }) => (
  <div aria-hidden="true" className="gs-sides-head">
    <span data-side="against">{against}</span>
    <span data-side="beside">{beside}</span>
  </div>
)

const battles = (n: number) => count(n, 'battle')
const pairsOf = (n: number) => count(n, 'pair')

const FRIENDS = 5

/** One nation as another has met it: the battles, and which of their players spend time together. */
function FacingRow({ report, of, facing, top, now }: { report: Report; of: string; facing: Facing; top: number; now: number }) {
  const { nation, ours, beside, against, last, company } = facing
  const friends = company ? friendsBetween(report, of, nation) : []
  const fought = beside + against
  const spend = `${pairsOf(company)} of their players ${company === 1 ? 'spends' : 'spend'} time together`
  return (
    <li>
      <p className="text-[16px] font-semibold leading-snug">
        <Named kind="nation" name={nation} />
        {ours ? <OursTag className="ml-2">Ours</OursTag> : null}
      </p>
      {fought ? (
        <>
          <span className="sr-only">
            {battles(beside)} side by side, {against} against each other.
          </span>
          <SidesBar against={against} beside={beside} top={top} />
          <SureMark className="mt-1" days={0} readings={0} said={`${battles(fought)}${last ? `, the last ${agoWords(last, now)}` : ''}`} sure={sureOfBattles(fought)} />
        </>
      ) : null}
      {friends.length ? (
        <details className="gs-more gs-friends">
          <summary>{spend}</summary>
          {friends.length < company || friends.length > FRIENDS ? <p className="text-[14px] text-ink-500">The closest:</p> : null}
          <ul className="space-y-2">
            {friends.slice(0, FRIENDS).map(({ one, other, words }) => (
              <li className="text-[15px] leading-snug" key={`${one.name} ${other}`}>
                <Named kind="player" name={one.name} /> and <Named kind="player" name={other} />
                <span className="block text-[14px] text-ink-500">{words}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : company ? (
        <p className="mt-1 text-[14px] text-ink-700">{spend}.</p>
      ) : null}
    </li>
  )
}

/** So many are told at once, and one more rather than fold it away. */
const MANY = 6
const TOP = 3

/** A nation's friends and opponents, each group under what it is. */
function Facings({ report, of, facings, now }: { report: Report; of: string; facings: Facing[]; now: number }) {
  const top = Math.max(1, ...facings.flatMap(({ beside, against }) => [beside, against]))
  const name = spoken(of)
  const groups = ([
    ['beside', `Fight on ${name}’s side`],
    ['against', `Fight against ${name}`],
    ['both', 'As often with it as against it'],
    [null, 'In no battle with it, but their players spend time together'],
  ] as const).flatMap(([lean, title]) => {
    const some = facings
      .filter((one) => leanOf(one) === lean)
      .sort((a, b) => Math.abs(b.beside - b.against) - Math.abs(a.beside - a.against) || b.company - a.company)
    return some.length ? [{ lean, title, some }] : []
  })
  const rows = (some: Facing[]) => (
    <ul className="gs-facings">
      {some.map((facing) => (
        <FacingRow facing={facing} key={facing.nation} now={now} of={of} report={report} top={top} />
      ))}
    </ul>
  )
  return (
    <div className="gs-facing-groups">
      {groups.map(({ lean, title, some }) => (
        <section aria-label={title} key={title}>
          <h4 className="flex items-center gap-2 text-[17px] font-semibold leading-snug text-ink-900">
            <Stroke kind={lean ?? 'company'} />
            {title}
          </h4>
          {lean ? <SidesHead against="Against each other" beside="Side by side" /> : null}
          {rows(some.length > MANY + 1 ? some.slice(0, MANY) : some)}
          {some.length > MANY + 1 ? (
            <details className="gs-more">
              <summary>The other {some.length - MANY}</summary>
              {rows(some.slice(MANY))}
            </details>
          ) : null}
        </section>
      ))}
    </div>
  )
}

/** In a nation's file. */
export function NationRelations({ report, nation, facings, now }: { report: Report; nation: string; facings: Facing[]; now: number }) {
  return (
    <>
      <p className="mb-5 max-w-2xl text-[15px] leading-snug text-ink-700">
        {facings.some(leanOf) ? `${BATTLE} A nation is on the side most of its fighters were on. ` : ''}
        {facings.some((one) => one.company) ? `Time together is ${COMPANY[0].toLowerCase()}${COMPANY.slice(1)}` : ''}
      </p>
      <Facings facings={facings} now={now} of={nation} report={report} />
    </>
  )
}

/** A line as the picture draws it, for the key and the headings. */
const Stroke = ({ kind }: { kind: Exclude<Lean, null> | 'company' }) => (
  <svg aria-hidden="true" className="gs-stroke" height={12} viewBox="0 0 34 12" width={34}>
    <path d="M2 6H32" data-kind={kind} strokeWidth={kind === 'company' ? 4 : 3.5} />
    {kind === 'both' ? <path d="M2 6H32" data-kind="over" strokeWidth={3.5} /> : null}
  </svg>
)

function Picture({ between, shown, chosen, onPick }: { between: Between[]; shown: Shown; chosen: string | null; onPick: (nation: string | null) => void }) {
  const [over, setOver] = useState<string | null>(null)
  const all = useMemo(() => campsOf(between), [between])
  const { camps, left } = useMemo(() => {
    if (!chosen) return all
    const ties = facingsOf(between, chosen).flatMap((one) => {
      const kind = kindIn(shown, { ...one, a: chosen, b: one.nation })
      return kind ? [{ nation: one.nation, weight: shown === 'company' ? one.company : Math.max(one.beside, one.against), below: kind === 'company' ? null : kind === 'against' }] : []
    })
    return roundOf(chosen, ties)
  }, [all, between, chosen, shown])
  // The nations about the one chosen are drawn for what they are to it, not to each other.
  const at = chosen ?? over
  const spot = new Map(camps.map((camp) => [camp.nation, camp]))
  const lines = between.flatMap((one) => {
    const [a, b, kind] = [spot.get(one.a), spot.get(one.b), kindIn(shown, one)]
    return a && b && kind && (!chosen || one.a === chosen || one.b === chosen) ? [{ one, a, b, kind, weight: shown === 'company' ? one.company : Math.max(one.beside, one.against), on: at === null || one.a === at || one.b === at }] : []
  })
  const fought = between.some(leanOf)
  const heaviest = Math.max(1, ...lines.map((line) => line.weight))
  const near = new Set(at === null ? [] : lines.filter((line) => line.on).flatMap(({ one }) => [one.a, one.b]))
  const width = (weight: number) => 1.75 + 5.25 * Math.sqrt(weight / heaviest)
  const kinds = (['beside', 'against', 'both', 'company'] as const).filter((kind) => lines.some((line) => line.kind === kind))
  const words = { beside: 'Fight side by side', against: 'Fight against each other', both: 'As often one as the other', company: 'Players spend time together' }
  return (
    <figure>
      <div className="gs-camps" data-round={chosen ? '' : undefined} onPointerLeave={() => setOver(null)}>
        <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">
          {[...lines].sort((a, b) => Number(a.on) - Number(b.on)).flatMap(({ one, a, b, kind, weight, on }) =>
            (kind === 'both' ? (['both', 'over'] as const) : [kind]).map((stroke) => (
              <path d={`M${(a.x * 100).toFixed(2)} ${(a.y * 100).toFixed(2)}L${(b.x * 100).toFixed(2)} ${(b.y * 100).toFixed(2)}`} data-kind={stroke} data-off={on ? undefined : ''} key={`${one.a} ${one.b} ${stroke}`} strokeWidth={width(weight).toFixed(2)} />
            )),
          )}
        </svg>
        {!chosen
          ? null
          : lines.map(({ one, a, b, weight }) => (
              <span aria-hidden="true" className="gs-camps-count" key={`${one.a} ${one.b}`} style={{ left: `${((a.x + b.x) * 50).toFixed(2)}%`, top: `${((a.y + b.y) * 50).toFixed(2)}%` }}>
                {weight}
              </span>
            ))}
        {camps.map(({ nation, x, y }) => (
          <button
            aria-label={chosen === nation ? `${spoken(nation)}: back to all nations` : `${spoken(nation)}: show its friends and opponents`}
            aria-pressed={chosen === nation}
            data-off={at !== null && at !== nation && !near.has(nation) ? '' : undefined}
            data-on={at === nation ? '' : undefined}
            key={nation}
            onClick={() => onPick(chosen === nation ? null : nation)}
            onPointerEnter={(event) => event.pointerType === 'mouse' && setOver(nation)}
            style={{ left: `${(x * 100).toFixed(2)}%`, top: `${(y * 100).toFixed(2)}%` }}
            type="button"
          >
            <span>{spoken(nation)}</span>
          </button>
        ))}
      </div>
      <figcaption className="mt-3 text-[14px] leading-snug text-ink-700">
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
          {kinds.map((kind) => (
            <li className="flex items-center gap-2" key={kind}>
              <Stroke kind={kind} />
              {words[kind]}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-ink-500">
          {chosen
            ? camps.length > 1
              ? `The figures are ${shown === 'battle' ? 'battles' : 'pairs of players'}. ${shown === 'battle' ? `Those above fight on ${spoken(chosen)}’s side${kinds.includes('both') ? ', or as often as not' : ''}; those below fight against it. ` : ''}${left ? `${left} more ${left === 1 ? 'is' : 'are'} only in the list. ` : ''}Choose another to see its own.`
              : shown === 'battle'
                ? 'In no battle with any other nation on record.'
                : 'None of its players is known to spend time with another nation’s.'
            : `Thicker for more ${shown === 'battle' ? 'battles' : 'pairs of players'}. ${fought ? 'Nations that fight together stand together. ' : ''}Where they stand is no place on the map. Choose one for its own friends and opponents.${left ? ` ${count(left, 'nation')} with less to tell ${left === 1 ? 'is' : 'are'} left out; find them by name above.` : ''}`}
        </p>
      </figcaption>
    </figure>
  )
}

/** Two nations, the most first, under the question they answer. */
function Answers({ title, note, rows, side }: { title: string; note?: string; rows: { one: Between; figure: number; words: string; also?: ReactNode }[]; side: 'beside' | 'against' | 'company' }) {
  if (!rows.length) return null
  const top = Math.max(...rows.map((row) => row.figure))
  const list = (some: typeof rows) => (
    <ul className="gs-answers">
      {some.map(({ one, figure, words, also }) => (
        <li key={`${one.a} ${one.b}`}>
          <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px] leading-snug">
            <span className="min-w-0 text-ink-700">
              <Named kind="nation" name={one.a} /> and <Named kind="nation" name={one.b} />
            </span>
            <span className="tabular-nums text-ink-900">{words}</span>
          </span>
          <span aria-hidden="true" className="gs-session" data-side={side} data-sure={side === 'company' ? undefined : sureOfBattles(one.beside + one.against)}>
            <i style={{ width: `${(figure / top) * 100}%` }} />
          </span>
          {also ? <span className="block text-[13px] text-ink-500">{also}</span> : null}
        </li>
      ))}
    </ul>
  )
  return (
    <section>
      <h3 className="flex items-center gap-2 text-[18px] font-semibold leading-snug text-ink-900">
        <Stroke kind={side} />
        {title}
      </h3>
      {note ? <p className="mt-0.5 text-[13px] leading-snug text-ink-500">{note}</p> : null}
      {list(rows.length > TOP + 1 ? rows.slice(0, TOP) : rows)}
      {rows.length > TOP + 1 ? (
        <details className="gs-more">
          <summary>The other {rows.length - TOP}</summary>
          {list(rows.slice(TOP))}
        </details>
      ) : null}
    </section>
  )
}

export const hasRelations = (report: Report) => betweenAbroad(report).length > 0

/** The briefing's: all the nations abroad, or the one chosen. Never Azania's own. */
export function Relations({ report, now }: { report: Report; now: number }) {
  const between = useMemo(() => betweenAbroad(report), [report])
  const fought = between.some(leanOf)
  const met = between.some((one) => one.company)
  const [shown, setShown] = useState<Shown>(fought ? 'battle' : 'company')
  const [chosen, setChosen] = useState<string | null>(null)
  const names = useMemo(() => [...new Set(between.flatMap(({ a, b }) => [a, b]))].sort((a, b) => spoken(a).localeCompare(spoken(b), 'en')), [between])
  const by = (figure: (one: Between) => number) => (a: Between, b: Between) => figure(b) - figure(a)
  const sided = (side: 'beside' | 'against') =>
    between
      .filter((one) => leanOf(one) === side || (one.beside === one.against && one[side]))
      .sort(by((one) => one[side]))
      .map((one) => {
        const other = one[side === 'beside' ? 'against' : 'beside']
        return { one, figure: one[side], words: battles(one[side]), also: other ? `and ${side === 'beside' ? 'against each other' : 'side by side'} in ${other}` : null }
      })
  const friends = between
    .filter((one) => one.company)
    .sort(by((one) => one.company))
    .map((one) => ({ one, figure: one.company, words: `${pairsOf(one.company)} of players`, also: leanOf(one) === 'against' ? 'though their nations fight each other' : null }))
  return (
    <div>
      {fought ? <p className="max-w-3xl text-pretty text-[16px] leading-relaxed text-ink-700">{BATTLE}</p> : null}
      <div className="gs-relations mt-4">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {fought && met ? (
              <div aria-label="What the lines show" className="flex flex-wrap gap-2" role="group">
                {([['battle', 'In battle'], ['company', 'Off the battlefield']] as const).map(([one, words]) => (
                  <button aria-pressed={shown === one} className="gs-filter" key={one} onClick={() => setShown(one)} type="button">
                    {words}
                  </button>
                ))}
              </div>
            ) : null}
            <select aria-label="Nation" className="gs-select" data-set={chosen ? '' : undefined} onChange={(event) => setChosen(event.target.value || null)} value={chosen ?? ''}>
              <option value="">All nations</option>
              {names.map((name) => (
                <option key={name} value={name}>
                  {spoken(name)}
                </option>
              ))}
            </select>
          </div>
          <Picture between={between} chosen={chosen} onPick={setChosen} shown={shown} />
        </div>
        <div className="min-w-0">
          {chosen ? (
            <>
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="text-[22px] font-semibold leading-snug">
                  <Named kind="nation" name={chosen} />
                </h3>
                <button className={cn(LINK, 'min-h-8 text-[15px]')} onClick={() => setChosen(null)} type="button">
                  Back to all nations
                </button>
              </div>
              <Facings facings={facingsOf(between, chosen)} key={chosen} now={now} of={chosen} report={report} />
              <p className="mt-6 text-[13px] leading-snug text-ink-500">
                {fought ? 'Battles are from the battle record; a nation is on the side most of its fighters were on. ' : ''}
                {met ? `Time together is ${COMPANY[0].toLowerCase()}${COMPANY.slice(1)}` : ''}
              </p>
            </>
          ) : (
            <div className="space-y-7">
              <Answers rows={sided('beside')} side="beside" title="Who fights side by side?" />
              <Answers rows={sided('against')} side="against" title="Who fights each other?" />
              <Answers note={COMPANY} rows={friends} side="company" title="Whose players spend time together?" />
              {fought ? <p className="text-[13px] leading-snug text-ink-500">From the battle record. A nation is on the side most of its fighters were on. A hollow bar: under five battles, so little to go on.</p> : null}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
