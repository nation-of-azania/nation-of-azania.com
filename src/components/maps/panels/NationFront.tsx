'use client'

import Link from 'next/link'
import { useMemo } from 'react'

import { cn } from '@/blocks/components/shared'
import { nationFit, relationWith } from '@/maps/abroad'
import { spoken } from '@/maps/data'
import { abroadHref, nationHref } from '@/maps/url'

import { useMaps } from '../context'
import { Swatch } from '../ui/Swatch'
import { NationAllies } from './Allies'
import { ComingText } from './coming'
import { StatTile } from './GrowthChart'
import { Look } from './islands'
import { EYEBROW, PanelSection } from './shared'
import { TheirSieges, WorldSieges } from './sieges'
import { StanceNote } from './Stance'
import { YourTown } from './standing'
import { AzaniaCard, Colophon, LargestNations, LINK, OnlineNow, plural } from './world'
import { WorldTeaser } from './WorldTeaser'

/** How many of its towns the front lists before its page has the rest. */
const TOWNS = 6

/**
 * The map's front for a player of another nation: theirs, as an Azanian's
 * is Azania's. Its sieges first, then its figures, who of it is on and who
 * would fight beside it; where Azania stands with it only after all that,
 * and then the rest of the server. Everything but its photos, its people
 * and its papers, which its own page has.
 */
export function NationFront({ name, slug }: { name: string; slug: string }) {
  const { world, data } = useMaps()
  const nation = world?.nationBySlug.get(slug) ?? null
  const towns = useMemo(() => (nation?.members ?? []).filter((town) => town.kind === 'town'), [nation])
  const fit = nation ? nationFit(nation) : null
  const residents = towns.reduce((sum, town) => sum + town.residents, 0)
  const chunks = towns.reduce((sum, town) => sum + town.chunks, 0)
  return (
    <div className="pb-6">
      <header className="px-4 pt-4">
        <p className={cn(EYEBROW, 'flex items-center gap-2')}>
          <Swatch colour={nation?.colour} />
          Your nation
        </p>
        <h1 className="mt-1 text-balance font-display text-2xl leading-tight text-sea-950">{spoken(name)} at a glance</h1>
        <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {fit ? (
            <Look className={LINK} target={{ bounds: fit }}>
              Show on the map
            </Look>
          ) : null}
          <Link className={LINK} href={nationHref(slug)}>
            Its page: photos, people and papers
          </Link>
        </p>
      </header>

      <TheirSieges nation={name} />
      <YourTown />

      {nation ? (
        <div className="mt-4 grid grid-cols-3 gap-2 px-4">
          <StatTile label="Towns" measure={null} points={undefined} value={towns.length} />
          <StatTile label="Residents" measure={null} points={undefined} value={residents} />
          <StatTile label="Chunks" measure={null} points={undefined} value={chunks} />
        </div>
      ) : (
        <ComingText className="mt-4 px-4 text-[15px] leading-relaxed" lines={3} />
      )}

      <OnlineNow nation={name} />
      <NationAllies nation={name} />

      {towns.length ? (
        <PanelSection
          action={
            towns.length > TOWNS ? (
              <Link className={cn(LINK, 'shrink-0 text-[13px]')} href={nationHref(slug)}>
                All {towns.length}
              </Link>
            ) : null
          }
          flush
          title="Towns"
        >
          <ul className="divide-y divide-sand-300/70">
            {towns.slice(0, TOWNS).map((town) => (
              <li key={town.slug}>
                <Link className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100" href={abroadHref(town.slug)}>
                  <Swatch className={town.capital ? 'h-3.5 w-3.5 border-2' : undefined} colour={nation?.colour} round />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
                      {spoken(town.name)}
                      {town.capital ? <span className={cn(EYEBROW, 'ml-2 align-middle')}>Capital</span> : null}
                    </span>
                    <span className="block truncate text-[13px] text-ink-500">
                      {plural(town.residents, 'resident')} · {plural(town.chunks, 'chunk')}
                      {town.ruler ? ` · ${town.ruler}` : ''}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </PanelSection>
      ) : null}

      <PanelSection title={`Azania and ${spoken(name)}`}>
        <StanceNote nation={name} relation={relationWith(name, data.relations)} />
      </PanelSection>

      <WorldSieges besides={name} />
      <LargestNations count={5} mine={name} />
      <WorldTeaser />
      <AzaniaCard />
      <Colophon />
    </div>
  )
}
