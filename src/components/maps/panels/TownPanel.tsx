import { BylineAvatar } from '@/components/site/BylineAvatar'
import { formatDate, minecraftHeadUrl } from '@/components/site/format'
import type { CensusPoint } from '@/lib/maps'
import { awayOf } from '@/maps/abroad'
import { spoken, townFit, type MapData, type MapTown } from '@/maps/data'
import type { Article } from '@/payload-types'

import { ComingClippings, ComingText, type Coming } from './coming'
import { GrowthChart, GrowthChartComing, Spark } from './GrowthChart'
import { AboutActions, AddHere, EmptyNote, EventsList, RulerPurse, Survey, TownBank } from './islands'
import { AwayParts, partsWords } from './parts'
import { HeaderPhotos } from './Photos'
import { ArticleLinks, Facts, PanelHead, PanelSection, PlaceRow } from './shared'
import { TownSiege } from './sieges'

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
  data,
  record,
  census,
  articles,
}: {
  town: MapTown
  data: MapData
  record: Coming<{ about: string | null; residents: string[] } | null>
  census: Coming<CensusPoint[]>
  articles: Coming<Article[]>
}) {
  const places = data.places
    .filter((place) => place.town === town.id)
    .sort((a, b) => a.name.localeCompare(b.name))
  const events = data.events.filter((event) => event.town === town.id)
  // The record's names; while it's on its way, the same list the map was given with the town.
  const residents = record === undefined ? town.names : (record?.residents ?? [])
  const shown = residents.slice(0, 6)
  const more = residents.length - shown.length
  const away = awayOf(town.parts)
  const main = townFit(town)
  // What the page has nothing of yet, once it's known: one quiet line at the foot, in place of a sentence under each empty section.
  const missing = [
    ...(record !== undefined && !record?.about ? (['about'] as const) : []),
    ...(places.length ? [] : (['places'] as const)),
    ...(events.length ? [] : (['events'] as const)),
    ...(articles !== undefined && articles.length === 0 ? (['papers'] as const) : []),
  ]
  const empty = (what: (typeof missing)[number]) => missing.includes(what)

  return (
    <article className="pb-6">
      {/*
        Its photos, as a place's: first, above the name, in the sidebar; on a phone under the name and the ruler, so the
        half-open sheet still says what the town is. Read in the name's order either way.
      */}
      <div className="flex flex-col">
        <PanelHead
          eyebrow={town.nation ? `Town · ${spoken(town.nation)}` : 'Town · without a nation'}
          title={spoken(town.name)}
        >
          <div className="mt-3 flex items-center gap-3">
            <BylineAvatar
              byline={{
                name: town.ruler ?? town.name,
                avatar: town.ruler
                  ? { url: minecraftHeadUrl(town.ruler), alt: '', pixelated: true }
                  : undefined,
              }}
              size={40}
              tone="gazette"
            />
            <div className="min-w-0">
              <p className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">Ruler</p>
              <p className="truncate text-[15px] font-semibold text-ink-900">
                {town.ruler ?? 'None recorded'}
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

      <TownSiege townyId={town.townyId} />

      <div className="mt-4 px-4">
        <Facts
          items={[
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

      <AwayParts away={away} from={town.home} town={town.name} />

      {empty('about') ? null : (
        <PanelSection action={record === undefined ? null : <AboutActions about={record?.about ?? null} town={town} />} title="About">
          {record === undefined ? (
            // A line in the note's type, as the quiet line that nothing is written yet takes: what most towns have.
            <ComingText className="text-[15px]" last="88%" lines={1} />
          ) : (
            <p className="az-arrive whitespace-pre-line text-[15px] leading-relaxed text-ink-700">{record?.about}</p>
          )}
        </PanelSection>
      )}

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

      {places.length ? (
        <PanelSection action={<AddHere town={town} />} flush title={`Places · ${places.length}`}>
          <ul className="divide-y divide-sand-300/70">
            {places.map((place) => (
              <li key={place.id}>
                <PlaceRow place={place} />
              </li>
            ))}
          </ul>
        </PanelSection>
      ) : null}

      {events.length ? (
        <PanelSection flush title="Events">
          <EventsList emptyNote="Nothing on in town just now." ids={events.map((event) => event.id)} />
        </PanelSection>
      ) : null}

      {empty('papers') ? null : (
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

      <EmptyNote about={record?.about ?? null} missing={missing} town={town} />
    </article>
  )
}
