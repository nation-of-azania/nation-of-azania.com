'use client'

import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { blocksBetween, farWords, homeNationOf, sameNation, worldSlug, type Abroad } from '@/maps/abroad'
import { spoken, type MapData } from '@/maps/data'
import type { Point } from '@/maps/geo'
import { isWithin, reachedFrom, reachOnto, reachOver, seatOf, withinReach, type Seat } from '@/maps/reach'
import { settlements } from '@/maps/sites'
import { abroadHref, nationHref, townHref } from '@/maps/url'
import { CAPITAL_WAR_RADIUS } from '@/maps/world'

import { useMaps } from '../context'
import { Pips, ReachBar } from '../ui/Marks'
import { ComingText } from './coming'
import { LINK, PanelSection } from './shared'

/**
 * Nation reach on the pages of towns and nations (src/maps/reach.ts), told
 * from where the reader stands: a player's from their own nation's
 * capital, everyone's from the capitals there are. The pages are cached and
 * the same for everybody, so it's all worked out here, from the world and
 * the viewer the shell already has, and it keeps its room until both are
 * in: what's under it stays where it is.
 */

const LIMIT = CAPITAL_WAR_RADIUS.toLocaleString('en-GB')

/** The rule a nation's reach rests on: the hint on each of these sections. */
const HINT = `A nation may besiege towns within ${LIMIT} blocks of its capital.`

/** The small head over a mark. */
const LABEL = 'font-label text-[11px] uppercase tracking-[0.18em] text-ink-500'
const WORDS = 'text-[14px] leading-relaxed text-ink-700'

const plural = (count: number, one: string) => `${count.toLocaleString('en-GB')} ${one}${count === 1 ? '' : 's'}`
const reachWord = (blocks: number) => (isWithin(blocks) ? 'within' : 'beyond')

/**
 * A distance against the reach: the bar and its within-or-beyond from the
 * exact distance, so they never disagree at the wall; only the figure
 * beside the bar is rounded, as farWords rounds it.
 */
function Reach({ blocks, words, className }: { blocks: number; words: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-x-2', className)}>
      <ReachBar className="min-w-0 flex-1" distance={blocks} figure={false} limit={CAPITAL_WAR_RADIUS} size="panel" words={words} />
      <span aria-hidden="true" className="shrink-0 font-mono text-[15px] font-semibold text-ink-900 tabular-nums">
        {farWords(blocks).replace(/ blocks$/, '')} <span className="font-normal text-ink-500">of {LIMIT} blocks</span>
      </span>
    </div>
  )
}

type Named = { key: string; name: string; href: string; after?: string }

/** Names in a sentence, each linked to its page: the first few, and the rest a press away. */
function Names({ list, few = 3 }: { list: Named[]; few?: number }) {
  const [all, setAll] = useState(false)
  // One over isn't worth a press.
  const folds = list.length > few + 1
  const shown = folds && !all ? list.slice(0, few) : list
  return (
    <>
      {shown.map((item, index) => (
        <span key={item.key}>
          {index ? (index === list.length - 1 ? ' and ' : ', ') : null}
          <Link className={LINK} href={item.href}>
            {spoken(item.name)}
          </Link>
          {item.after}
        </span>
      ))}
      {folds ? (
        <>
          {all ? ' · ' : ' and '}
          <button aria-expanded={all} className={cn(LINK, 'focus-visible:outline-saffron-500')} onClick={() => setAll((value) => !value)} type="button">
            {all ? 'show fewer' : `${list.length - few} more`}
          </button>
        </>
      ) : null}
    </>
  )
}

const nationNamed = (seat: Seat, after?: string): Named => ({ key: seat.nation, name: seat.nation, href: nationHref(worldSlug(seat.nation)), after })

/** A town's own page: Azania's have theirs, the rest are abroad. */
type ReachTown = { key: string; name: string; href: string; home: Point | null; settled: boolean }

/** A nation's towns and sites: Azania's as the map holds them, any other's from the world. */
function townsOf(nation: string, data: MapData, world: Abroad): ReachTown[] {
  if (sameNation(nation, homeNationOf(data.towns)))
    return data.towns.map((town) => ({ key: town.slug, name: town.name, href: townHref(town.slug), home: town.home, settled: town.kind === 'town' }))
  return (world.nations.find((other) => sameNation(other.name, nation))?.members ?? []).map((town) => ({
    key: town.slug,
    name: town.name,
    href: abroadHref(town.slug),
    home: town.home,
    settled: town.kind === 'town',
  }))
}

/** Who's asking, once that and the world are in; null until then. 'down' when the world can't be read. */
function useAsker(): { world: Abroad; mine: string | null; azanian: boolean } | 'down' | null {
  const { world, worldStatus, viewer, viewerSettled, mine } = useMaps()
  if (!world) return worldStatus === 'down' ? 'down' : null
  // A browser that knew its player before needn't wait to be told again.
  if (!viewerSettled && !mine) return null
  return { world, mine, azanian: viewer.kind === 'azania' }
}

const Down = () => <p className="text-[14px] text-ink-500">The Rulercraft map isn’t answering, so its distances can’t be told just now.</p>

/**
 * A town's or a site's, last on its page, so that nothing is under it to
 * move: how far it is from the reader's own capital, when they have one
 * and it isn't their own nation's; and for everybody, the nations whose
 * capitals reach it.
 */
export function TownReach({ town, home, nation }: { town: string; home: Point | null; /** Its own nation, as Towny has it. */ nation: string | null }) {
  const asker = useAsker()
  const world = asker && asker !== 'down' ? asker.world : null
  const [x, z] = home ?? []
  const reached = useMemo(() => (world && x !== undefined && z !== undefined ? reachedFrom(world.reading, [x, z], nation) : []), [world, x, z, nation])
  if (!home) return null

  let body: ReactNode
  if (asker === 'down') body = <Down />
  else if (!asker) body = <ComingText className={WORDS} lines={2} />
  else {
    const { mine, azanian } = asker
    const foreign = mine !== null && !sameNation(mine, nation)
    const seat = foreign ? seatOf(asker.world.reading, mine) : null
    const blocks = seat ? blocksBetween(seat.home, home) : null
    const own = azanian ? 'Azania’s' : 'your'
    const its = azanian ? 'its' : 'your'
    // Its own nation's bar has said whether that one reaches it.
    const others = seat ? reached.filter((other) => !sameNation(other.nation, seat.nation)) : reached
    const also = others.length < reached.length
    body = (
      <>
        {seat && blocks !== null ? (
          <div className="mb-2.5">
            <p className={LABEL}>
              From {spoken(seat.town)}, {own} capital · <strong className="font-semibold text-ink-700">{reachWord(blocks)} {its} reach</strong>
            </p>
            <Reach
              blocks={blocks}
              className="mt-1.5"
              words={`${farWords(blocks)} from ${spoken(seat.town)}, ${own} capital: ${reachWord(blocks)} ${own} reach, which is ${LIMIT} blocks from the capital`}
            />
          </div>
        ) : foreign ? (
          <p className={cn(WORDS, 'mb-1.5')}>{spoken(mine)} has no capital on the map, so its reach can’t be told.</p>
        ) : null}
        <p className={WORDS}>
          {others.length ? (
            <>
              {also ? 'Also within' : 'Within'} the reach of {plural(others.length, also || seat || !nation ? 'nation' : 'other nation')}:{' '}
              <Names key={town} list={others.map((other) => nationNamed(other))} />.
            </>
          ) : (
            `${also || seat || nation ? 'No other nation’s' : 'No nation’s'} capital has ${spoken(town)} within reach.`
          )}
        </p>
      </>
    )
  }
  return (
    <PanelSection hint={`${HINT} The nations are named nearest first.`} title="Nation reach">
      <div className="min-h-12">{body}</div>
    </PanelSection>
  )
}

/**
 * A nation's: against the reader's own nation, both ways; for anyone
 * without one, what lies within its reach; and on the reader's own
 * nation's page, whose capitals reach its towns.
 */
export function NationReach({ nation }: { nation: string }) {
  const { data, mine: known } = useMaps()
  const asker = useAsker()
  const name = spoken(nation)
  let title = 'Nation reach'
  let body: ReactNode
  if (asker === 'down') body = <Down />
  else if (!asker) body = <ComingText className={WORDS} lines={3} />
  else {
    const { world, mine, azanian } = asker
    const seat = seatOf(world.reading, nation)
    const yours = mine && !sameNation(mine, nation) ? seatOf(world.reading, mine) : null
    if (mine && sameNation(mine, nation)) body = <Onto nation={nation} towns={townsOf(nation, data, world).filter((town) => town.settled)} world={world} />
    else if (!seat) body = <p className={WORDS}>{name} has no capital on the map, so its reach can’t be told.</p>
    else if (yours) {
      title = azanian ? 'Its reach and Azania’s' : 'Its reach and yours'
      body = (
        <Between
          azanian={azanian}
          members={townsOf(nation, data, world)}
          name={name}
          ours={(azanian ? settledOf(data) : townsOf(mine!, data, world).filter((town) => town.settled))}
          seat={seat}
          yours={yours}
        />
      )
    } else body = <Over name={name} seat={seat} world={world} />
  }
  return (
    <PanelSection hint={HINT} title={title}>
      {/* What's to come is far taller for a reader of another nation, whom the browser mostly knows before the world is in. */}
      <div className={!asker && known && !sameNation(known, nation) ? 'min-h-56' : 'min-h-[4.5rem]'}>{body}</div>
    </PanelSection>
  )
}

/** Azania's towns, its held sites apart: what other nations' reach is counted against. */
const settledOf = (data: MapData): ReachTown[] =>
  settlements(data.towns).map((town) => ({ key: town.slug, name: town.name, href: townHref(town.slug), home: town.home, settled: true }))

/** What lies within a nation's reach, for a reader of no nation. */
function Over({ name, seat, world }: { name: string; seat: Seat; world: Abroad }) {
  const { towns, sites, nations, free } = useMemo(() => reachOver(world.reading, seat), [world, seat])
  const held = [towns ? plural(towns, 'town') : null, sites ? plural(sites, 'site') : null].filter(Boolean).join(' and ')
  return (
    <p className={WORDS}>
      From {spoken(seat.town)}, its capital, {name} reaches{' '}
      {held ? `${held} of ${plural(nations, 'other nation')}` : 'no other nation’s towns'}
      {free ? `, and ${plural(free, 'town')} of no nation` : ''}.
    </p>
  )
}

/** Whose capitals reach a nation's towns, on its own people's page of it. */
function Onto({ nation, towns, world }: { nation: string; towns: ReachTown[]; world: Abroad }) {
  const onto = reachOnto(world.reading, nation, towns)
  if (!onto.length) return <p className={WORDS}>No other nation’s capital has a town of {spoken(nation)}’s within reach.</p>
  return (
    <p className={WORDS}>
      {plural(onto.length, 'nation')} {onto.length === 1 ? 'has' : 'have'} towns of {spoken(nation)}’s within reach:{' '}
      <Names key={nation} list={onto.map(({ seat, reached }) => nationNamed(seat, ` (${reached === towns.length ? 'all' : reached} of ${towns.length})`))} />.
    </p>
  )
}

/** The two capitals' distance against the reach, then each side's towns within the other's, as pips with the names. */
function Between({
  seat,
  name,
  members,
  yours,
  ours,
  azanian,
}: {
  seat: Seat
  name: string
  members: ReachTown[]
  yours: Seat
  /** The reader's own nation's towns, its sites apart. */
  ours: ReachTown[]
  /** An Azanian reads of Azania by name; anyone else, of "yours". */
  azanian: boolean
}) {
  const between = blocksBetween(seat.home, yours.home)
  const theirs = withinReach(seat, ours)
  const reachable = withinReach(yours, members)
  const your = azanian ? 'Azania’s' : 'your'
  const side = (label: string, done: ReachTown[], of: ReachTown[], words: string, none: string) => (
    <div>
      <p className={LABEL}>{label}</p>
      <div className="mt-1.5">
        <Pips done={done.length} of={of.length} size="panel" words={words} />
      </div>
      <p className={cn('mt-1', WORDS)}>{done.length ? <Names few={6} list={done} /> : <span className="text-ink-500">{none}</span>}</p>
    </div>
  )
  return (
    <div className="space-y-3">
      <div>
        <p className={LABEL}>
          {spoken(seat.town)} to {spoken(yours.town)}, capital to capital
        </p>
        <Reach
          blocks={between}
          className="mt-1.5"
          words={`${spoken(seat.town)}, ${name}’s capital, is ${farWords(between)} from ${spoken(yours.town)}, ${azanian ? 'Azania’s' : 'yours'}: ${reachWord(between)} the ${LIMIT}-block reach`}
        />
      </div>
      {side(`Within ${name}’s reach`, theirs, ours, `${theirs.length} of ${your} ${ours.length} towns within ${name}’s reach`, `None of ${your} towns.`)}
      {side(`Within ${azanian ? 'Azania’s' : 'yours'}`, reachable, members, `${reachable.length} of ${name}’s ${members.length} towns within ${your} reach`, 'None of its towns.')}
    </div>
  )
}
