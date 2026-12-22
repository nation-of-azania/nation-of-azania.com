'use client'

import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { homeNationOf, sameNation, worldSlug, type Abroad } from '@/maps/abroad'
import { townOfName } from '@/maps/battle'
import { spoken } from '@/maps/data'
import { isAzanias } from '@/maps/homes'
import { settlements } from '@/maps/sites'
import { eventPhase } from '@/maps/time'
import { nationHref, WORLD_PATH } from '@/maps/url'
import { Crest } from '@/components/site/Crest'

import { useMaps } from '../context'
import { useStore } from '../hooks'
import { TextButton } from '../ui/chrome'
import { Head } from '../ui/Head'
import { Icon } from '../ui/icons'
import { PlayerName } from '../ui/PlayerName'
import { Swatch } from '../ui/Swatch'
import { ComingText } from './coming'
import { EventsList } from './islands'
import { PanelSection } from './shared'

/**
 * The parts the fronts are made of that are about the server rather than
 * any one nation (./WorldFront.tsx, ./NationFront.tsx): who's online, the
 * largest nations, and the way to Azania. All drawn from what the map has
 * already fetched; nothing here asks for anything.
 */

export const LINK = 'text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500'

export const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`

/** The world's totals over players' towns, as the world view counts them: the sites' bots are nobody. */
export function totalsOf(world: Abroad): { towns: number; residents: number; nations: number } {
  const towns = world.reading.towns.filter((town) => town.kind === 'town')
  return {
    towns: towns.length,
    residents: towns.reduce((sum, town) => sum + town.residents, 0),
    nations: new Set(towns.map((town) => town.nation?.trim()).filter(Boolean)).size,
  }
}

type NationLine = { name: string; slug: string; colour: string | null; towns: number; residents: number }

/** Every nation by its people, Azania among them where it falls. */
export function nationsByPeople(world: Abroad): NationLine[] {
  const colours = new Map(world.reading.nations.map((nation) => [nation.name, nation.colour]))
  const lines = new Map<string, NationLine>()
  for (const town of world.reading.towns) {
    if (town.kind !== 'town' || !town.nation) continue
    const line = lines.get(town.nation) ?? {
      name: town.nation,
      slug: world.nationByName.get(town.nation)?.slug ?? worldSlug(town.nation),
      colour: colours.get(town.nation) ?? null,
      towns: 0,
      residents: 0,
    }
    line.towns++
    line.residents += town.residents
    lines.set(town.nation, line)
  }
  return [...lines.values()].sort((a, b) => b.residents - a.residents || a.name.localeCompare(b.name))
}

/** How many heads the fronts show before the rest fold. */
const HEADS = 6

/**
 * Who's online, as the heads on the map have it: a few to press, each
 * flying the map to them, and the rest a press away. `nation`, on a
 * player's own front, gives only theirs, and says how many others are on.
 * It says so when the feed is resting, down or off, rather than nobody.
 */
export function OnlineNow({ nation }: { nation?: string }) {
  const { liveStore, data, world, pickOnline, setExtra } = useMaps()
  const live = useStore(liveStore)
  const [all, setAll] = useState(false)
  const towns = useMemo(
    () => world?.reading.towns ?? data.towns.map((town) => ({ name: town.name, nation: town.nation, people: town.names, home: town.home })),
    [world, data.towns],
  )
  const listed = useMemo(
    () =>
      live.players
        .map((player) => ({ player, town: townOfName(player.name, towns) }))
        .filter(({ town }) => !nation || sameNation(town?.nation ?? null, nation)),
    [live.players, towns, nation],
  )
  const online = live.online ?? live.players.length
  const words: Record<typeof live.status, ReactNode> = {
    live: nation
      ? `Nobody of ${spoken(nation)} just now; ${online === 1 ? 'one other is' : `${online} others are`} on.`
      : online
        ? `${plural(online, 'player')} on, all hidden from the map.`
        : 'Nobody just now. The world is all yours.',
    asking: 'Asking who’s on…',
    down: 'The Rulercraft map isn’t answering, so who’s on isn’t known.',
    resting: 'Paused while you were away. Touch the map and everyone’s back.',
    off: (
      <span className="flex items-center gap-3">
        <span className="min-w-0 flex-1">The players are switched off on your map.</span>
        <TextButton className="shrink-0 px-2.5 py-1" onClick={() => setExtra('players', true)}>
          Show them
        </TextButton>
      </span>
    ),
  }
  const shown = all ? listed : listed.slice(0, HEADS)
  const count = live.status === 'live' ? ` · ${nation ? `${listed.length} of ${online}` : online}` : ''
  return (
    <PanelSection flush={shown.length > 0} title={`Online now${count}`}>
      {shown.length ? (
        <>
          <ul className="grid grid-cols-2 gap-x-1 px-2">
            {shown.map(({ player, town }) => (
              <li className="min-w-0" key={player.name}>
                <button
                  aria-label={`Show ${player.name} on the map`}
                  className="flex w-full items-center gap-2.5 px-2 py-1.5 text-left transition-colors hover:bg-sand-100 focus-visible:outline-saffron-500"
                  onClick={() => pickOnline(player)}
                  type="button"
                >
                  <Head name={player.name} px={26} />
                  <span className="min-w-0 flex-1">
                    <PlayerName className="block truncate font-mono text-[13px] font-semibold tracking-[0.02em] text-ink-900" name={player.name} />
                    <span className="block truncate text-[12px] text-ink-500">
                      {town ? (nation || !town.nation ? spoken(town.name) : spoken(town.nation)) : 'No town'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {listed.length > HEADS ? (
            <button aria-expanded={all} className={cn(LINK, 'ml-4 mt-1 text-[13px]')} onClick={() => setAll((value) => !value)} type="button">
              {all ? 'Fewer' : `All ${listed.length}`}
            </button>
          ) : null}
        </>
      ) : (
        <div className="text-[15px] leading-relaxed text-ink-500">{words[live.status]}</div>
      )}
    </PanelSection>
  )
}

/** The largest nations by people, each a way to its page; `mine`, the viewer's own, picked out where it falls. */
export function LargestNations({ count = 6, mine }: { count?: number; mine?: string }) {
  const { world, worldStatus } = useMaps()
  const nations = useMemo(() => (world ? nationsByPeople(world) : null), [world])
  if (!nations && worldStatus === 'down') return null
  const most = Math.max(1, nations?.[0]?.residents ?? 1)
  return (
    <PanelSection
      action={
        <Link className={cn(LINK, 'shrink-0 text-[13px]')} href={WORLD_PATH}>
          {nations ? `All ${nations.length}, ranked` : 'All, ranked'}
        </Link>
      }
      flush
      title="Largest nations"
    >
      {nations ? (
        <ol className="divide-y divide-sand-300/70">
          {nations.slice(0, count).map((nation) => (
            <li key={nation.name}>
              <Link className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100" href={nationHref(nation.slug)}>
                <Swatch colour={nation.colour} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
                      {spoken(nation.name)}
                      {sameNation(nation.name, mine ?? null) ? <span className="ml-2 text-[13px] font-normal text-ink-500">yours</span> : null}
                    </span>
                    <span className="shrink-0 text-[13px] text-ink-500 tabular-nums">
                      {plural(nation.residents, 'person', 'people')} · {plural(nation.towns, 'town')}
                    </span>
                  </span>
                  <span aria-hidden="true" className="mt-1 block h-1 w-full bg-sand-200">
                    <span className="block h-full bg-sea-700" style={{ width: `${Math.max(1, (nation.residents / most) * 100)}%` }} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <ComingText className="px-4 text-[15px] leading-loose" lines={6} />
      )}
    </PanelSection>
  )
}

/**
 * Azania, on a map that isn't an Azanian's: one card, since the map's
 * makers live there and it has the most drawn on it,
 * then what's coming up, which anybody may turn up to.
 */
export function AzaniaCard() {
  const { data, now } = useMaps()
  const home = homeNationOf(data.towns) ?? 'Azania'
  const coming = data.events.filter((event) => isAzanias(event) && eventPhase(event, now) !== 'past')
  const places = data.places.filter(isAzanias).length
  const roads = data.roads.filter(isAzanias).length
  const drawn = [
    plural(settlements(data.towns).length, 'town'),
    ...(places ? [plural(places, 'place')] : []),
    ...(roads ? [plural(roads, 'road')] : []),
  ]
  return (
    <PanelSection flush hint="Azeegle is an Azanian firm. Azania’s places, roads and events are drawn by the people who live there, as any town’s can be." title={`From ${spoken(home)}`}>
      <Link
        className="group mx-4 flex items-center gap-3 border border-sand-300 bg-sand-50 px-3 py-2.5 transition-colors hover:border-sea-700 hover:bg-sand-100"
        href={nationHref(worldSlug(home))}
      >
        <Crest className="h-8 w-auto shrink-0 text-sea-800" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">{spoken(home)}, where this map is made</span>
          <span className="block truncate text-[13px] text-ink-500">{drawn.join(' · ')}</span>
        </span>
        <Icon className="h-4 w-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" name="arrow" />
      </Link>
      {coming.length ? (
        <div className="mt-2 [&_button]:px-4">
          <EventsList emptyNote="" ids={coming.slice(0, 3).map((event) => event.id)} />
        </div>
      ) : null}
    </PanelSection>
  )
}

/** Whose the pictures and the towns are, at a front's foot. */
export function Colophon() {
  return (
    <p className="mt-6 px-4 text-[13px] leading-relaxed text-ink-500">
      Pictures from the Rulercraft map, towns from Towny, places by the players who live there. Everything else is Azeegle’s, including the mistakes, which we call features.
    </p>
  )
}
