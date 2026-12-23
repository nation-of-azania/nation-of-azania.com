import { GovSecSlot } from '@/components/govsec/gate'
import { formatDate } from '@/components/site/format'
import type { CensusPoint } from '@/lib/maps'
import { awayOf } from '@/maps/abroad'
import { spoken, townFit, type MapTown } from '@/maps/data'
import type { Article } from '@/payload-types'

import { PlayerName } from '../ui/PlayerName'
import { About } from './About'
import { ComingClippings, type Coming } from './coming'
import { CompaniesHere } from './Companies'
import { GrowthChart, GrowthChartComing, Spark } from './GrowthChart'
import { RulerPurse, Survey, TownBank } from './islands'
import { OurNation, OurTownHead, OurTownNation } from './ours'
import { AwayParts, partsWords } from './parts'
import { HeaderPhotos } from './Photos'
import { TownReach } from './reach'
import { aboutOurs, ArticleLinks, Facts, PanelHead, PanelSection, RulerHead } from './shared'
import { TownSiege } from './sieges'
import { EmptyNote, PlacesHere, WaitingAsks } from './standing'

/** "Oct 10 2026", as Towny writes it, in the site's own date form; the raw text if it won't parse. */
function foundedOn(raw: string | null): string | null {
  if (!raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : (formatDate(date.toISOString()) ?? raw)
}

/**
 * A town's page: its photos at the head (./Photos.tsx), Towny's facts with
 * the ruler's head, the mayor's own lines, its outposts and any claims
 * detached from it (src/maps/claims.ts, each shown on the map on
 * request), its growth from the census, its
 * places and events, and what the papers have written about it. Drawn by
 * the shell the moment the town is opened, before its page arrives, with
 * the record, the census and the papers still to come (./coming.tsx).
 */
export function TownPanel({
  town,
  record,
  census,
  articles,
}: {
  town: MapTown
  record: Coming<{ about: string | null; residents: string[] } | null>
  census: Coming<CensusPoint[]>
  articles: Coming<Article[]>
}) {
  // The record's names; while it's on its way, the same list the map was given with the town.
  const residents = record === undefined ? town.names : (record?.residents ?? [])
  const shown = residents.slice(0, 6)
  const more = residents.length - shown.length
  const away = awayOf(town.parts)
  const main = townFit(town)
  // Undefined while it's on its way; the foot of the page says what there's none of (EmptyNote).
  const about = record === undefined ? undefined : (record?.about ?? null)
  const unwritten = articles !== undefined && articles.length === 0

  return (
    <article className="pb-6">
      {/*
        Its photos, as a place's: first, above the name, in the sidebar; on a phone under the name and the ruler, so the
        half-open sheet still says what the town is. Read in the name's order either way.
      */}
      <div className="flex flex-col">
        <PanelHead
          eyebrow={<OurTownHead town={town} />}
          title={spoken(town.name)}
        >
          <div className="mt-3 flex items-center gap-3">
            <RulerHead ruler={town.ruler} town={town.name} />
            <div className="min-w-0">
              <p className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">Ruler</p>
              <p className="text-[15px] font-semibold text-ink-900">
                <PlayerName name={town.ruler ?? 'None recorded'} />
              </p>
              <RulerPurse townyId={town.townyId} />
            </div>
          </div>
          {town.home ? (
            <Survey className="mt-3" fit={main} point={town.home} town={town} y={64} />
          ) : null}
        </PanelHead>
        <HeaderPhotos
          className="mt-4 lg:order-first lg:mt-0"
          name={spoken(town.name)}
          owner={{ kind: 'town', id: town.id }}
          photos={town.photos}
        />
      </div>

      <GovSecSlot lead subject={{ kind: 'town', name: town.name }} />

      <TownSiege townyId={town.townyId} />
      <WaitingAsks town={{ id: town.id, key: town.townyId }} />

      <div className="mt-4 px-4">
        <Facts
          items={[
            { label: 'Nation', value: <OurTownNation town={town} /> },
            {
              label: town.residents === 1 ? 'Resident' : 'Residents',
              // The count with the census's line beside it, where the census has one (the chart below has the dates).
              value: (
                <>
                  <span className="inline-flex items-center gap-2">
                    {town.residents}
                    {census && census.length > 1 ? <Spark className="h-4 w-14" measure="residents" values={census.map((point) => point.residents)} /> : null}
                  </span>
                  {shown.length ? ` · ${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}` : ''}
                </>
              ),
            },
            { label: 'Bank', value: <TownBank townyId={town.townyId} /> },
            {
              label: 'Claimed chunks',
              value: `${town.chunks.toLocaleString('en-GB')}${partsWords(away)}`,
            },
            { label: 'Founded', value: foundedOn(town.founded) ?? 'Not recorded' },
            { label: 'Culture', value: town.culture ? spoken(town.culture) : 'Not chosen' },
            { label: 'Religion', value: town.religion ? spoken(town.religion) : 'Not chosen' },
          ]}
        />
      </div>

      <GovSecSlot className="mx-4 mt-5" subject={{ kind: 'town', name: town.name }} />

      <AwayParts away={away} from={town.home} town={town.name} />

      <About about={about} of={aboutOurs(town)} />

      <PanelSection hint="The census: the town’s residents and claimed chunks, read from the Rulercraft map once a day." title="Growth">
        {census === undefined ? (
          <div className="space-y-4">
            <GrowthChartComing label="Residents" />
            <GrowthChartComing label="Claimed chunks" />
          </div>
        ) : census.length === 0 ? (
          <p className="az-arrive text-[15px] italic text-ink-500">
            The census starts with the next reading of the map.
          </p>
        ) : (
          <div className="az-arrive space-y-4">
            <GrowthChart label="Residents" measure="residents" points={census} />
            <GrowthChart label="Claimed chunks" measure="chunks" points={census} />
          </div>
        )}
      </PanelSection>

      <PlacesHere town={{ id: town.id, key: town.townyId }} />

      <CompaniesHere townKey={town.townyId} />

      <OurNation town={town} />

      {unwritten ? null : (
        <PanelSection title="In the papers">
          {articles === undefined ? (
            <ComingClippings />
          ) : (
            <div className="az-arrive">
              <ArticleLinks articles={articles} emptyNote="Nothing written about the town yet." />
            </div>
          )}
        </PanelSection>
      )}

      <EmptyNote about={about} papers={unwritten} town={town} />

      <TownReach home={town.home} nation={town.nation} town={town.name} />
    </article>
  )
}
