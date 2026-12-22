'use client'

import { useMemo } from 'react'

import { homeNationOf, sameNation } from '@/maps/abroad'
import { azaniaSide, bySiegeWeight, siegeHeadline, siegeTitle, type SiegeSide } from '@/maps/sieges'
import { spoken } from '@/maps/data'
import type { Siege } from '@/maps/world'

import { useMaps } from '../context'
import { TextButton } from '../ui/chrome'
import { SiegeBadge, SiegeFigures, SiegeLine } from '../ui/Siege'
import { PanelSection } from './shared'

/**
 * The sieges in the panels, read from the war the shell polls (the panels
 * themselves are cached pages, and a siege moves by the battle session):
 * Azania's own at the top of the front, unmissable; the rest of the
 * server's lower down; a besieged town's on its page; a nation's on its.
 */

/** Every siege with the side in it of the viewer's own nation, or of Azania's on its own page; its own first. */
function useSieges(whose?: 'azania'): { siege: Siege; side: SiegeSide }[] {
  const { war, data, sides } = useMaps()
  return useMemo(() => {
    const home = whose ? { nation: homeNationOf(data.towns), towns: data.towns } : sides
    return bySiegeWeight(war.sieges.map((siege) => ({ siege, side: azaniaSide(siege, home) })))
  }, [war.sieges, data.towns, sides, whose])
}

/** Said under the sieges while the Rulercraft map isn't answering: they're the last known, as of when. */
function Stale() {
  const { war } = useMaps()
  if (war.status !== 'down' || !war.at) return null
  const at = new Date(war.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  return (
    <p className="mt-1 text-[12px] italic text-ink-500">
      As last known, at {at}: the Rulercraft map isn’t answering just now.
    </p>
  )
}

/** One siege in full: its badge, Azania's part in a headline, its figures, and the way to it on the map. */
function SiegeBlock({ siege, side, us, className }: { siege: Siege; side: SiegeSide; us?: string; className?: string }) {
  const { openSiege } = useMaps()
  return (
    <section
      aria-label={siegeTitle(siege)}
      className={`border border-l-4 border-coral-600/40 border-l-coral-600 bg-coral-600/5 px-3 py-2.5 ${className ?? ''}`}
    >
      <div className="flex items-start gap-2.5">
        <SiegeBadge className="mt-0.5 h-8 w-8" side={side} siege={siege} />
        <div className="min-w-0 flex-1">
          <p className="font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-coral-700">
            {siege.battle ? 'Siege · a battle on' : 'Siege · quiet'}
          </p>
          <h2 className="font-display text-xl leading-tight text-coral-700">{siegeHeadline(siege, side, us)}</h2>
          <p className="mt-0.5 text-[14px] text-ink-500">{siegeTitle(siege)}</p>
        </div>
      </div>
      <SiegeFigures className="mt-2" siege={siege} />
      <TextButton className="mt-2 px-2.5 py-1.5" onClick={() => openSiege(siege.townId)} tone="primary">
        Show on the map
      </TextButton>
      <Stale />
    </section>
  )
}

/** Azania's sieges, at the top of the front: its towns besieged, then those it presses. */
export function OurSieges() {
  const ours = useSieges('azania').filter((entry) => entry.side)
  if (!ours.length) return null
  return (
    <div className="mt-4 space-y-3 px-4">
      {ours.map(({ siege, side }) => (
        <SiegeBlock key={siege.townId} side={side} siege={siege} />
      ))}
    </div>
  )
}

/** A siege as a row: its badge, title, and town and progress, with Show. */
function SiegeRow({ siege, side }: { siege: Siege; side: SiegeSide }) {
  const { openSiege } = useMaps()
  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <SiegeBadge side={side} siege={siege} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink-900">{siegeTitle(siege)}</span>
        {/* The town, the sessions fought as pips (the one on now half-filled, named "1 of 3 battle sessions fought") and the state. */}
        <SiegeLine className="text-[13px] text-ink-500" siege={siege} />
      </span>
      <TextButton className="shrink-0 px-2.5 py-1" onClick={() => openSiege(siege.townId)}>
        Show
      </TextButton>
    </li>
  )
}

/** The rest of the server's sieges, on the front: Azania isn't in them, but they are news. */
export function OtherSieges() {
  const others = useSieges('azania').filter((entry) => !entry.side)
  if (!others.length) return null
  return <SiegeSection entries={others} title={`Sieges on the server · ${others.length}`} />
}

/** Every siege on the server, whoever's: on the world's front, and beside a player's own nation (`besides`, whose own are told above). None is worth saying too. */
export function WorldSieges({ besides }: { besides?: string }) {
  const { war } = useMaps()
  const all = useSieges()
  const shown = besides ? all.filter(({ siege }) => !involves(siege, besides)) : all
  if (!shown.length) {
    // Before the war has answered there's nothing to say either way; beside a nation's own, none elsewhere isn't news.
    if (besides || war.status === 'asking' || war.status === 'down') return null
    return (
      <PanelSection title="Sieges">
        <p className="text-[15px] text-ink-500">None on the server just now.</p>
      </PanelSection>
    )
  }
  return <SiegeSection entries={shown} title={`${besides ? 'Sieges elsewhere' : 'Sieges'} · ${shown.length}`} />
}

function SiegeSection({ entries, title }: { entries: { siege: Siege; side: SiegeSide }[]; title: string }) {
  return (
    <PanelSection flush title={title}>
      <ul className="divide-y divide-sand-300/70">
        {entries.map(({ siege, side }) => (
          <SiegeRow key={siege.townId} side={side} siege={siege} />
        ))}
      </ul>
      <div className="px-4">
        <Stale />
      </div>
    </PanelSection>
  )
}

/** A town's own siege, on its page, Azanian or abroad, by Towny's id. */
export function TownSiege({ townyId }: { townyId: string | null }) {
  const { mine } = useMaps()
  const entry = useSieges().find(({ siege }) => townyId && siege.townId === townyId)
  if (!entry) return null
  return <SiegeBlock className="mx-4 mt-4" side={entry.side} siege={entry.siege} us={mine ? spoken(mine) : undefined} />
}

/** Whether a nation is in a siege: pressing it, holding out against it, or its the town besieged. */
export const involves = (siege: Siege, nation: string): boolean =>
  sameNation(siege.attacker, nation) || sameNation(siege.defender, nation) || sameNation(siege.townNation, nation)

/** The viewer's own nation's sieges, at the top of their front as Azania's are of its: unmissable, and told from their side. */
export function TheirSieges({ nation }: { nation: string }) {
  const theirs = useSieges().filter(({ siege }) => involves(siege, nation))
  if (!theirs.length) return null
  return (
    <div className="mt-4 space-y-3 px-4">
      {theirs.map(({ siege }) => (
        <SiegeBlock key={siege.townId} side={sameNation(siege.attacker, nation) ? 'attacking' : 'defending'} siege={siege} us={spoken(nation)} />
      ))}
    </div>
  )
}

/** A nation's sieges, on its page: those it presses and those it holds out against. */
export function NationSieges({ nation }: { nation: string }) {
  const theirs = useSieges().filter(({ siege }) => involves(siege, nation))
  if (!theirs.length) return null
  return (
    <PanelSection flush title={`Sieges · ${theirs.length}`}>
      <ul className="divide-y divide-sand-300/70">
        {theirs.map(({ siege, side }) => (
          <SiegeRow key={siege.townId} side={side} siege={siege} />
        ))}
      </ul>
    </PanelSection>
  )
}
