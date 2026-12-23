import Link from 'next/link'

import { GovSecSlot } from '@/components/govsec/gate'
import type { CensusPoint } from '@/lib/maps'
import { homeNationOf, worldSlug } from '@/maps/abroad'
import { beliefsOf } from '@/maps/beliefs'
import { spoken, type MapData } from '@/maps/data'
import { isAzanias } from '@/maps/homes'
import { STANCE_COLOURS } from '@/maps/palette'
import { holdingsOf, incomeWords, settlements, siteFacts, siteTitle } from '@/maps/sites'
import { nationHref, townHref } from '@/maps/url'

import { SiteBadge } from '../layers/SiteMark'
import { STANCE_ORDER, StanceSwatch, stanceLabel } from '../ui/Diplomacy'
import { Icon } from '../ui/icons'
import { BeliefsSection } from './BeliefsChart'
import type { Coming } from './coming'
import { StatTile } from './GrowthChart'
import { EventsList, LayerToggle } from './islands'
import { OurCapital } from './ours'
import { HeaderPhotos } from './Photos'
import { NationReach } from './reach'
import { OtherSieges, OurSieges } from './sieges'
import { EYEBROW, PanelSection } from './shared'
import { YourTown } from './standing'
import { DiplomatHint } from './Stance'
import { StatementLink } from './Statement'
import { YourViews } from './views'
import { WorldTeaser } from './WorldTeaser'

/**
 * Azania at a glance: its own page (/maps/nation/azania), and the map's
 * front for an Azanian (./Front.tsx). The nation's photos at the head (./Photos.tsx),
 * the nation at a glance (its totals, with the
 * census's trend beneath), what it holds, where it stands with the other
 * nations, what's on, and the towns.
 * Server-rendered, so a search engine and a reader without JavaScript get
 * the nation in words. The figures count players' towns alone: a held
 * quarry's bot isn't a resident, and its fixed claims aren't growth. The
 * shell draws it at once on the way back to the front, the census's
 * trends still to come.
 */
export function HomePanel({ data, census }: { data: MapData; census: Coming<CensusPoint[]> }) {
  const towns = settlements(data.towns).sort(
    (a, b) => b.residents - a.residents || a.name.localeCompare(b.name),
  )
  const home = homeNationOf(data.towns)
  const residents = towns.reduce((sum, town) => sum + town.residents, 0)
  const chunks = towns.reduce((sum, town) => sum + town.chunks, 0)
  const { sites, total } = holdingsOf(data.towns)
  const since = census?.[0]?.date
  const relations = [...data.relations].sort(
    (a, b) => STANCE_ORDER.indexOf(a.stance) - STANCE_ORDER.indexOf(b.stance) || a.nation.localeCompare(b.nation),
  )

  // What the tiles' figures rest on: the players' towns, as Towny has them, and the census's trend beneath two of them.
  const recorded = since ? `Recorded daily from the Rulercraft map since ${since}.` : 'Recorded daily from the Rulercraft map.'

  return (
    <div className="pb-6">
      {/* The nation's photos, as a town's: above the title in the sidebar, under it on a phone. */}
      <div className="flex flex-col">
        <header className="px-4 pt-4">
          <p className={EYEBROW}>The Nation of Azania</p>
          <h1 className="mt-1 font-display text-2xl leading-tight text-sea-950">
            Azania at a glance
          </h1>
          <OurCapital className="mt-1.5 text-[15px] text-ink-500" />
        </header>
        <HeaderPhotos
          className="mt-4 lg:order-first lg:mt-0"
          name="Azania"
          owner={{ kind: 'nation' }}
          photos={data.nation.photos}
        />
      </div>
      {home ? <GovSecSlot lead ours subject={{ kind: 'nation', name: home }} /> : null}
      {/* A siege Azania is in leads the front, before anything else. */}
      <OurSieges />
      <YourTown />
      <div className="mt-4 grid grid-cols-3 gap-2 px-4">
        <StatTile hint="Players’ towns, as Towny has them: a held site is no town." label="Towns" measure={null} points={census} value={towns.length} />
        <StatTile hint={`Everyone living in the towns, with the census’s trend. ${recorded}`} label="Residents" measure="residents" points={census} value={residents} />
        <StatTile hint={`The chunks the towns claim (16 × 16 blocks each), with the census’s trend. ${recorded}`} label="Chunks" measure="chunks" points={census} value={chunks} />
      </div>
      {home ? <GovSecSlot className="mx-4 mt-5" ours subject={{ kind: 'nation', name: home }} /> : null}
      {/* And the whole server beside the nation: the world view (./WorldPanel.tsx). */}
      <WorldTeaser />

      {/* What the nation's towns chose, in game: their mayors' cultures and religions, by its people. */}
      <BeliefsSection beliefs={beliefsOf(data.towns)} towns={towns.length} />

      {/* A ledger, not a dashboard: what the nation holds and what each pays, with the day's total under a rule. */}
      {sites.length ? (
        <PanelSection flush hint="Sites the server runs and Azania holds, each paying the nation daily for as long as it does. They change hands by siege." title="Holdings">
          <ul className="divide-y divide-sand-300/70">
            {sites.map((site) => {
              const facts = siteFacts(site)!
              return (
                <li key={site.id}>
                  <Link
                    className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100"
                    href={townHref(site.slug)}
                  >
                    <SiteBadge className="h-5 w-5 shrink-0" facts={facts} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
                        {spoken(site.name)}
                      </span>
                      <span className="block truncate text-[13px] text-ink-500">{siteTitle(facts)}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[13px] tracking-[0.04em] text-saffron-600 tabular-nums">
                      {incomeWords(facts.income) ?? 'pays nothing'}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          {total > 0 ? (
            <p className="mx-4 mt-1 flex items-baseline justify-between gap-3 border-t border-sand-300 pt-2 text-[15px]">
              <span className="text-ink-500">
                Together, a day
              </span>
              <span className="font-mono text-[14px] font-semibold tracking-[0.04em] text-ink-900 tabular-nums">
                ${total.toLocaleString('en-GB')}
              </span>
            </p>
          ) : null}
        </PanelSection>
      ) : null}

      {/* Where Azania stands, friends first: the nations the admins have named, each opening its page. */}
      {relations.length ? (
        <PanelSection
          action={
            <LayerToggle
              className="text-[13px] text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900"
              layer="diplomacy"
              off="Hide on the map"
              on="Show on the map"
            />
          }
          flush
          hint="Where Azania stands with the other nations, as its diplomats set it. Every nation not listed is neutral."
          title="Azania’s diplomacy"
        >
          <ul className="divide-y divide-sand-300/70">
            {relations.map((relation) => (
              <li key={relation.nation}>
                <Link
                  className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100"
                  href={nationHref(worldSlug(relation.nation))}
                >
                  <StanceSwatch className="h-3.5 w-5" stance={relation.stance} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
                      {spoken(relation.nation)}
                    </span>
                    {relation.note ? (
                      <span className="block truncate text-[13px] text-ink-500">{relation.note}</span>
                    ) : null}
                  </span>
                  <span
                    className="shrink-0 font-label text-[11px] font-semibold uppercase tracking-[0.16em]"
                    style={{ color: STANCE_COLOURS[relation.stance].text }}
                  >
                    {stanceLabel(relation.stance)}
                  </span>
                </Link>
                {/* Beside the row, not in it: the row opens the nation, this the Government's word on it. */}
                {relation.statement ? <StatementLink className="pb-2.5 pl-12 pr-4" statement={relation.statement} /> : null}
              </li>
            ))}
          </ul>
        </PanelSection>
      ) : (
        <DiplomatHint relations={relations.length} />
      )}

      {/* Whose capitals reach its towns, for an Azanian; for anyone else, how the two nations' reaches lie. */}
      <NationReach nation={homeNationOf(data.towns) ?? 'Azania'} />

      <OtherSieges />

      {/*
        For anyone who may draw views: theirs, so a view made for an article has a home here.
        Asked for afresh each time they're shown, so by the page itself, not by its preview too.
      */}
      {census === undefined ? null : <YourViews />}

      <PanelSection flush title="What’s on">
        <EventsList emptyNote="Nothing announced yet." ids={data.events.filter(isAzanias).map((event) => event.id)} />
      </PanelSection>

      <PanelSection flush title="Towns">
        <ul className="divide-y divide-sand-300/70">
          {towns.map((town) => (
            <li key={town.id}>
              <Link
                className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100"
                href={townHref(town.slug)}
              >
                <Icon className="h-4 w-4 shrink-0 text-sea-800" name="town" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
                    {spoken(town.name)}
                  </span>
                  <span className="block truncate text-[13px] text-ink-500">
                    {town.residents} resident{town.residents === 1 ? '' : 's'} ·{' '}
                    {town.chunks.toLocaleString('en-GB')} chunks
                    {town.ruler ? ` · ${town.ruler}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </PanelSection>

      {/* The colophon: whose the pictures and the towns are, and the way to the papers. */}
      <p className="mt-6 px-4 text-[13px] leading-relaxed text-ink-400">
        Pictures from the Rulercraft map, towns from Towny; the rest drawn by the people who live there.{' '}
        <Link
          className="text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900"
          href="/gov"
        >
          The Gazette
        </Link>{' '}
        ·{' '}
        <Link
          className="text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900"
          href="/times"
        >
          The Times
        </Link>
      </p>
    </div>
  )
}
