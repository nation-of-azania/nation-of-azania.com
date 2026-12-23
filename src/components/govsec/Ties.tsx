'use client'

import type { PlayerFile, Sure, TieKind } from '@/govsec/report'
import { spoken } from '@/maps/data'

import { kindOf, tieWords } from './places'
import { Face, Named, OursTag, SureMark } from './marks'
import { SidesBar, SidesHead } from './Relations'
import { BATTLE } from './sides'
import { count, listed, same } from './words'

/**
 * Whom a player has to do with: first whose side they fight on, by nation,
 * which is on record; then the people, by what kind of thing it is. Company
 * is worked out from who was near whom, and moved on together; those of
 * nations at odds who were near each other are left unclear, since the map
 * can't tell a fight from a talk. Two who fought each other before they were
 * of one nation are no opponents, and are told apart. Fighting beside one's
 * own nation is no news: those are only named.
 */

type Tie = PlayerFile['with'][number]
type Kind = TieKind | 'formerly'

const KINDS: Record<Kind, { title: string; words: string; mark: string }> = {
  company: { title: 'Spends time with', words: 'Worked out from the map: near each other, calmly, more than once. Near isn’t always together.', mark: 'M5 7h12M5 7.01V7M17 7.01V7' },
  beside: { title: 'Fights alongside', words: 'On the same side in three battles or more.', mark: 'M3 4h13M13 1l3 3-3 3M3 10h13M13 7l3 3-3 3' },
  against: { title: 'Fights against', words: 'On the other side in three battles or more.', mark: 'M1 7h8M6 4l3 3-3 3M21 7h-8M16 4l-3 3 3 3' },
  formerly: { title: 'Once opponents, now of one nation', words: 'They fought each other before both were of the nation they’re of now.', mark: 'M1 7h8M6 4l3 3-3 3M21 7h-8M16 4l-3 3 3 3' },
  unclear: { title: 'Near, but unclear', words: 'Their nations are at odds. It may have been a fight or a talk.', mark: 'M3 7h3M9.500 7h3M16 7h3' },
}
const TieMark = ({ kind }: { kind: Kind }) => (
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
  return kind === 'beside' || kind === 'against' ? <SureMark days={0} readings={0} said="" sure={sure} /> : <SureMark days={tie.days} readings={tie.readings} sure={sure} />
}

/** For whom they fight, and against whom, in a sentence and then nation by nation. */
function Wars({ player }: { player: PlayerFile }) {
  const { fought, nation } = player
  // Their own first, then the ones they've most to do with.
  const wars = [...(player.wars ?? [])].sort((a, b) => Number(same(b.nation, nation)) - Number(same(a.nation, nation)))
  if (!wars.length) return fought ? <p className="mb-5 text-[15px] text-ink-700">In {count(fought, 'recorded battle')} so far.</p> : null
  const called = (name: string) => `${spoken(name)}${same(name, nation) ? ', their own nation,' : ''}`
  const most = (side: 'for' | 'against') => {
    const other = side === 'for' ? 'against' : 'for'
    return wars.filter((war) => war[side] > war[other]).sort((a, b) => b[side] - a[side]).slice(0, 2)
  }
  const [friends, foes] = [most('for'), most('against')]
  const said = [
    friends.length ? `for ${listed(friends.map((war) => `${called(war.nation)} in ${count(war.for, 'battle')}`))}` : null,
    foes.length ? `against ${listed(foes.map((war) => `${called(war.nation)} in ${friends.length ? war.against : count(war.against, 'battle')}`))}` : null,
  ].filter((one) => one !== null)
  const top = Math.max(1, ...wars.flatMap((war) => [war.for, war.against]))
  return (
    <div className="mb-8 max-w-2xl">
      <p className="text-pretty text-[17px] leading-snug text-ink-900">
        {fought ? `In ${count(fought, 'recorded battle')} so far. ` : ''}
        {said.length ? `Fought ${said.join(', and ')}.` : 'As often for one nation as against it.'}
      </p>
      <div className="mt-4">
        <SidesHead against="Fought against it" beside="Fought for it" />
        <ul className="gs-facings">
          {wars.map((war) => (
            <li key={war.nation}>
              <p className="text-[15px] font-semibold leading-snug">
                <Named kind="nation" name={war.nation} />
                {war.ours ? <OursTag className="ml-2">Ours</OursTag> : null}
                {same(war.nation, nation) ? <span className="text-[14px] font-normal text-ink-500"> their own nation</span> : war.for && war.against ? <span className="text-[14px] font-normal text-ink-500"> on both sides, at different times</span> : null}
              </p>
              <span className="sr-only">
                For it in {count(war.for, 'battle')}, against it in {war.against}.
              </span>
              <SidesBar against={war.against} beside={war.for} top={top} />
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-[13px] leading-snug text-ink-500">
        From the battle record. {BATTLE} So a battle usually counts here twice: for the one they helped, and against the other. A hollow bar: under five battles, so little to go on.
      </p>
    </div>
  )
}

export function Ties({ player, told }: { player: PlayerFile; told: boolean }) {
  const kindOfTie = (tie: Tie): Kind => (tie.formerly && kindOf(tie) === 'against' ? 'formerly' : kindOf(tie))
  const own = (tie: Tie) => same(tie.nation, player.nation)
  const groups = (['company', 'beside', 'against', 'formerly', 'unclear'] as const).flatMap((kind) => {
    const all = player.with.filter((tie) => kindOfTie(tie) === kind)
    // Those from elsewhere first: they're the news.
    const ties = kind === 'beside' ? all.filter((tie) => !own(tie) || tie.formerly) : [...all.filter((tie) => !own(tie)), ...all.filter(own)]
    const comrades = kind === 'beside' ? all.filter((tie) => !ties.includes(tie)) : []
    return all.length ? [{ kind, ties, comrades }] : []
  })
  return (
    <>
      <Wars player={player} />
      {groups.length ? (
        <div className="gs-ties">
          {groups.map(({ kind, ties, comrades }) => (
            <section aria-label={KINDS[kind].title} key={kind}>
              <h4 className="flex items-center gap-2 text-[16px] font-semibold text-ink-900">
                <TieMark kind={kind} />
                {KINDS[kind].title}
              </h4>
              <p className="mt-0.5 text-[13px] leading-snug text-ink-500">{KINDS[kind].words}</p>
              {ties.length ? (
                <ul className="mt-2.5 space-y-3">
                  {ties.map((tie) => (
                    <Row key={tie.name} tie={tie} />
                  ))}
                </ul>
              ) : null}
              {comrades.length ? (
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink-700">
                  {ties.length ? 'And of' : 'Of'} their own nation:{' '}
                  {comrades.map((tie, i) => (
                    <span key={tie.name}>
                      {i ? ', ' : ''}
                      <Named kind="player" name={tie.name} /> ({count(tie.beside ?? 0, 'battle')})
                    </span>
                  ))}
                  .
                </p>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <p className="text-[15px] text-ink-500">Nobody often enough to name{told ? ': it takes meetings on two days, or three battles' : ''}.</p>
      )}
    </>
  )
}
