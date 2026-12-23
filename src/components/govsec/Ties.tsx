'use client'

import type { PlayerFile, Sure, TieKind } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { kindOf, tieWords } from './places'
import { Face, Named, OursTag, SureMark } from './marks'
import { count } from './words'

/**
 * Whom a player has to do with, by what kind of thing it is. Sides in
 * battle are on record; company is worked out from who was near whom, and
 * moved on together; and those of nations at odds who were near each other
 * are left unclear, since the map can't tell a fight from a talk.
 */

type Tie = PlayerFile['with'][number]

const KINDS: Record<TieKind, { title: string; words: string; mark: string }> = {
  company: { title: 'Keeps company with', words: 'Worked out from the map: near each other, calmly, more than once.', mark: 'M5 7h12M5 7.01V7M17 7.01V7' },
  beside: { title: 'Fights beside', words: 'From the battle record: on the same side.', mark: 'M3 4h13M13 1l3 3-3 3M3 10h13M13 7l3 3-3 3' },
  against: { title: 'Fights against', words: 'From the battle record: on opposite sides.', mark: 'M1 7h8M6 4l3 3-3 3M21 7h-8M16 4l-3 3 3 3' },
  unclear: { title: 'Near, but unclear', words: 'Their nations are at odds. It may have been a fight or a talk.', mark: 'M3 7h3M9.500 7h3M16 7h3' },
}
export const TieMark = ({ kind }: { kind: TieKind }) => (
  <svg aria-hidden="true" className="gs-tie-mark" data-kind={kind} height={14} viewBox="0 0 22 14" width={22}>
    <path d={KINDS[kind].mark} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} />
    {kind === 'company' ? <path d="M4 7h.01M18 7h.01" stroke="currentColor" strokeLinecap="round" strokeWidth={6} /> : null}
  </svg>
)

const Row = ({ tie }: { tie: Tie }) => (
  <li className="flex items-start gap-3">
    <Face name={tie.name} px={28} />
    <div className="min-w-0 flex-1 text-[15px] leading-snug">
      <Named className="font-semibold" kind="player" name={tie.name} />
      <span className="text-[14px] text-ink-500"> {tie.ours ? <OursTag /> : tie.nation ? `of ${spoken(tie.nation)}` : 'of no nation'}</span>
      <span className="block text-[14px] text-ink-700">{tieWords(tie)}</span>
      {tie.sure ? <TieSure sure={tie.sure} tie={tie} /> : null}
    </div>
  </li>
)
function TieSure({ tie, sure }: { tie: Tie; sure: Sure }) {
  const kind = kindOf(tie)
  return kind === 'beside' || kind === 'against' ? <SureMark days={0} readings={0} said={count(tie[kind] ?? 0, 'battle')} sure={sure} /> : <SureMark days={tie.days} readings={tie.readings} sure={sure} />
}

export function Ties({ player, told }: { player: PlayerFile; told: boolean }) {
  const groups = (['company', 'beside', 'against', 'unclear'] as const).flatMap((kind) => {
    const ties = player.with.filter((tie) => kindOf(tie) === kind)
    return ties.length ? [{ kind, ties }] : []
  })
  return (
    <>
      {player.fought ? <p className="mb-4 text-[15px] text-ink-700">In {count(player.fought, 'recorded battle')} so far.</p> : null}
      {groups.length ? (
        <div className="gs-ties">
          {groups.map(({ kind, ties }) => (
            <section aria-label={KINDS[kind].title} key={kind}>
              <h4 className="flex items-center gap-2 text-[16px] font-semibold text-ink-900">
                <TieMark kind={kind} />
                {KINDS[kind].title}
              </h4>
              <p className="mt-0.5 text-[13px] leading-snug text-ink-500">{KINDS[kind].words}</p>
              <ul className="mt-2.5 space-y-3">
                {ties.map((tie) => (
                  <Row key={tie.name} tie={tie} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="text-[15px] text-ink-500">Nobody often enough to name{told ? ': it takes meetings on two days, or three battles' : ''}.</p>
      )}
    </>
  )
}
