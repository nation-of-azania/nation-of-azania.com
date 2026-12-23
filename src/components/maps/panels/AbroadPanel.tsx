import Link from 'next/link'

import { GovSecSlot } from '@/components/govsec/gate'
import { formatDate } from '@/components/site/format'
import {
  type AbroadFacts,
  type NationSummary,
  type TradingAround,
} from '@/maps/abroad'
import { spoken, type MapPhoto, type Relation } from '@/maps/data'
import type { Bounds } from '@/maps/geo'
import { nationInk, NO_NATION } from '@/maps/palette'
import { incomeWords, isSiteKind, resourceWords, siteTitle, type SiteFacts } from '@/maps/sites'
import type { SpawnRoute, SpawnTown } from '@/maps/spawn'
import { isServerKind } from '@/maps/trading'
import { abroadHref } from '@/maps/url'
import type { Article } from '@/payload-types'

import { SiteBadge } from '../layers/SiteMark'
import { PlayerName } from '../ui/PlayerName'
import { Swatch } from '../ui/Swatch'
import { NationAllies } from './Allies'
import { BeliefsSection } from './BeliefsChart'
import { About } from './About'
import type { Coming } from './coming'
import { Arrival, Look, Survey } from './islands'
import { NationPeople, Residents } from './people'
import { HeadNation, ItsNation, NationLink } from './nation'
import { ArticleLinks, EYEBROW, Facts, LINK, money, PanelHead, PanelSection, RulerHead } from './shared'
import { AwayParts, partsWords } from './parts'
import { HeaderPhotos } from './Photos'
import { NationReach, TownReach } from './reach'
import { NationSieges, TownSiege } from './sieges'
import { StanceNote } from './Stance'
import { CompaniesHere } from './Companies'
import { PlacesHere, WaitingAsks } from './standing'
import { TradingPanel } from './TradingPanel'

/**
 * The panels of the world abroad: a town of another nation (or of none)
 * and another nation, each light — what Towny says of it, the way there,
 * its people (for Azania's outlaw lists: ./people.tsx), where Azania
 * stands with it (./Stance.tsx, set right there by its diplomats), and
 * its place in the world — with what its own residents have put on the
 * map: photos at the head, as Azania's own towns have (./Photos.tsx), and
 * its places and events (./standing.tsx). No census is kept of it. The server's own places, its trading outposts and
 * landmarks, have a panel of their own (./TradingPanel.tsx), since they
 * are no towns. Server-rendered
 * from the world's reading (src/lib/abroad.ts), so a link unfurls and a
 * search engine reads it; the map is told where to look (Arrival), since
 * the world itself reaches the browser after the page.
 */

/** "Oct 10 2026", as Towny writes it, in the site's own date form. */
function foundedOn(raw: string | null): string | null {
  if (!raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : (formatDate(date.toISOString()) ?? raw)
}

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`

const siteOf = (town: AbroadFacts): SiteFacts | null =>
  isSiteKind(town.kind) ? { kind: town.kind, income: town.income, resource: town.resource, note: null } : null

const whereTo = (fit: Bounds | null, home: AbroadFacts['home']) =>
  fit ? { bounds: fit } : home ? { centre: home, zoom: 0 } : null

/** Where a page abroad's facts come from, and what the map keeps of them: the head's hint on every page abroad. */
const SOURCE_HINT = 'Towny’s figures from the Rulercraft map, read every quarter of an hour; nothing of them is kept here.'

/**
 * A town abroad: its photos at the head, as one of Azania's own towns has
 * them, set by its residents (./Photos.tsx); its nation, ruler, residents
 * and claims, its spawn when anyone may use it, and a site's pay; or one
 * of the server's own places, in its own panel.
 */
export function AbroadTownPanel({
  town,
  nation,
  relation,
  route,
  trading,
  photos,
  about,
  articles,
}: {
  town: AbroadFacts
  nation: NationSummary | null
  /** Where Azania stands with its nation; null when neutral. */
  relation: Relation | null
  route: SpawnRoute<SpawnTown> | null
  /** For one of the server's own places, the trading outposts around it. */
  trading: TradingAround | null
  /** Its photos (Abroad photos), read with the page; undefined while the page is on its way. */
  photos: Coming<MapPhoto[]>
  /** What its mayor has written of it, kept beside the photos; undefined while the page is on its way. */
  about: Coming<string | null>
  /** What Azania's papers have written about it; undefined while the page is on its way. */
  articles: Coming<Article[]>
}) {
  if (isServerKind(town.kind)) return <TradingPanel kind={town.kind} place={town} route={route} trading={trading} />
  const site = siteOf(town)
  const ring = nation ? nationInk(nation.colour).line : NO_NATION.line
  const pays = site ? incomeWords(site.income) : null
  const produces = site?.kind === 'quarry' ? resourceWords(site.resource) : null
  const holder = nation ? spoken(nation.name) : null
  const eyebrow = site ? (
    <span className="inline-flex items-center gap-2">
      <SiteBadge className="h-5 w-5" facts={site} ring={ring} />
      {siteTitle(site)}
      <span aria-hidden="true">·</span>
      <span>held by {nation ? <HeadNation nation={nation} /> : 'nobody'}</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-2">
      <Swatch colour={nation?.colour} free={!town.nation} round />
      {town.capital ? 'Capital' : 'Town'}
      <span aria-hidden="true">·</span>
      {nation ? <HeadNation nation={nation} /> : <span>of no nation</span>}
    </span>
  )

  return (
    <article className="pb-6">
      <Arrival target={whereTo(town.fit, town.home)} />
      {/* Its photos, as one of Azania's towns has them: above the name in the sidebar, under it on a phone. */}
      <div className="flex flex-col">
        <PanelHead eyebrow={eyebrow} hint={SOURCE_HINT} title={spoken(town.name)}>
          {site ? (
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
              {pays ? (
                <>
                  <span className="font-body text-2xl font-semibold leading-none text-ink-900 tabular-nums">
                    ${site.income!.toLocaleString('en-GB')}
                  </span>
                  <span className="text-[15px] text-ink-500">a day to {holder ?? 'whoever takes it'}</span>
                </>
              ) : (
                <span className="text-[15px] text-ink-500">What it pays isn’t recorded.</span>
              )}
            </p>
          ) : (
            <div className="mt-3 flex items-center gap-3">
              <RulerHead ruler={town.ruler} town={town.name} />
              <div className="min-w-0">
                <p className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">Ruler</p>
                <p className="text-[15px] font-semibold text-ink-900">
                  <PlayerName name={town.ruler ?? 'None recorded'} />
                </p>
                {town.rulerBalance !== null ? (
                  <p className="text-[13px] text-ink-500">
                    Purse <span className="font-semibold tabular-nums text-ink-700">{money(town.rulerBalance)}</span>
                  </p>
                ) : null}
              </div>
            </div>
          )}
          {town.home ? (
            <Survey
              className="mt-3"
              fit={town.fit}
              fitLabel={site ? 'Fit to the site' : 'Fit to town'}
              hint={
                site
                  ? 'A site has no spawn of its own: that is the nearest anyone may use, and the walk from it.'
                  : town.publicSpawn === false
                    ? 'Its own spawn is private, for its residents: that is the nearest anyone may use, and the walk.'
                    : undefined
              }
              point={town.home}
              route={route}
              town={route?.town.name === town.name ? route.town : undefined}
              y={64}
            />
          ) : null}
        </PanelHead>
        {/* A town the map gives no Towny id has nothing to keep its photos by. */}
        {town.id ? (
          <HeaderPhotos
            className="mt-4 lg:order-first lg:mt-0"
            name={spoken(town.name)}
            owner={{ kind: 'abroad-town', id: town.id, slug: town.slug }}
            photos={photos}
          />
        ) : null}
      </div>

      {site ? null : <GovSecSlot lead subject={{ kind: 'town', name: town.name }} />}

      <TownSiege townyId={town.id} />
      {town.id ? <WaitingAsks town={{ id: null, key: town.id }} /> : null}

      <div className="mt-4 px-4">
        <Facts
          items={
            site
              ? [
                  { label: 'What it is', value: siteTitle(site) },
                  ...(produces ? [{ label: 'Produces', value: produces.adjective }] : []),
                  { label: 'Held by', value: nation ? <NationLink nation={nation} /> : 'Nobody: the server’s own' },
                  { label: 'Extent', value: `${plural(town.chunks, 'chunk')}${partsWords(town.away)}` },
                ]
              : [
                  { label: 'Nation', value: nation ? <NationLink nation={nation} /> : 'None' },
                  { label: town.residents === 1 ? 'Resident' : 'Residents', value: town.residents.toLocaleString('en-GB') },
                  { label: 'Bank', value: town.bank === null ? 'Not shown' : <span className="tabular-nums">{money(town.bank)}</span> },
                  {
                    label: 'Claimed chunks',
                    value: `${town.chunks.toLocaleString('en-GB')}${partsWords(town.away)}`,
                  },
                  { label: 'Founded', value: foundedOn(town.founded) ?? 'Not recorded' },
                  { label: 'Culture', value: town.culture ? spoken(town.culture) : 'Not chosen' },
                  { label: 'Religion', value: town.religion ? spoken(town.religion) : 'Not chosen' },
                ]
          }
        />
      </div>

      {nation ? <StanceNote className="mx-4 mt-4" nation={nation.name} quietWhenNeutral relation={relation} /> : null}

      {site ? null : <GovSecSlot className="mx-4 mt-5" subject={{ kind: 'town', name: town.name }} />}

      {town.id && !site ? (
        <About
          about={about}
          invites
          of={{ town: { kind: 'abroad-town', id: town.id, slug: town.slug }, ruler: town.ruler, name: spoken(town.name), site: false }}
        />
      ) : null}

      {/* What its own people have put on the map, and the way for them to add more; first, since its people come for it. */}
      {town.id ? <PlacesHere town={{ id: null, key: town.id }} whenEmpty /> : null}

      <CompaniesHere townKey={town.id || null} />

      <Residents town={town} />

      {site ? (
        <PanelSection title="Terms">
          <p className="text-[15px] leading-relaxed text-ink-700">
            {/^[aeiou]/i.test(siteTitle(site)) ? 'An' : 'A'} {siteTitle(site).toLowerCase()} the server runs. It changes hands by siege, so whoever holds it is
            worth knowing.
          </p>
        </PanelSection>
      ) : null}

      <AwayParts away={town.away} from={town.home} of={site ? 'site' : 'town'} town={town.name} />

      {nation ? (
        <ItsNation
          capital={nation.capital ? { name: nation.capital.name, href: abroadHref(nation.capital.slug) } : null}
          isCapital={town.capital}
          nation={nation}
        />
      ) : null}

      {articles?.length ? (
        <PanelSection hint="Articles in Azania’s papers that name it." title="In the papers">
          <ArticleLinks articles={articles} emptyNote="" />
        </PanelSection>
      ) : null}

      <TownReach home={town.home} nation={town.nation} town={town.name} />
    </article>
  )
}

/** Another nation: its photos at the head, set by its towns' residents; its totals, its capital, what it holds, and its towns. */
export function NationPanel({
  nation,
  relation,
  fit,
  members,
  photos,
  articles,
}: {
  nation: NationSummary
  /** Where Azania stands with it; null when neutral. */
  relation: Relation | null
  fit: Bounds | null
  members: AbroadFacts[]
  /** Its photos (Abroad photos), read with the page; undefined while the page is on its way. */
  photos: Coming<MapPhoto[]>
  /** The papers' articles that name it (Articles → nations); undefined while the page is on its way. */
  articles: Coming<Article[]>
}) {
  const towns = members.filter((town) => town.kind === 'town')
  const sites = members
    .filter((town) => isSiteKind(town.kind))
    .sort((a, b) => (b.income ?? 0) - (a.income ?? 0) || a.name.localeCompare(b.name))
  const total = sites.reduce((sum, site) => sum + (site.income ?? 0), 0)
  // Its towns' banks together, as far as the map gives them.
  const banked = towns.filter((town) => town.bank !== null)
  const treasury = banked.reduce((sum, town) => sum + (town.bank ?? 0), 0)
  const ring = nationInk(nation.colour).line
  return (
    <article className="pb-6">
      <Arrival target={fit ? { bounds: fit } : null} />
      {/* Its photos, as Azania's own on the map's front: above the name in the sidebar, under it on a phone. */}
      <div className="flex flex-col">
        <PanelHead
          eyebrow={
            <span className="inline-flex items-center gap-2">
              <Swatch colour={nation.colour} />
              Nation
            </span>
          }
          hint={SOURCE_HINT}
          title={spoken(nation.name)}
        >
          <p className="mt-2 text-[15px] text-ink-500">
            {plural(towns.length, 'town')}
            {sites.length ? ` and ${plural(sites.length, 'site')}` : ''} · {plural(nation.residents, 'resident')} ·{' '}
            {plural(nation.chunks, 'chunk')}
          </p>
          {fit ? (
            <p className="mt-2 text-[12px]">
              <Look className={LINK} target={{ bounds: fit }}>
                Fit to the nation
              </Look>
            </p>
          ) : null}
        </PanelHead>
        <HeaderPhotos
          className="mt-4 lg:order-first lg:mt-0"
          name={spoken(nation.name)}
          owner={{ kind: 'abroad-nation', name: nation.name, slug: nation.slug }}
          photos={photos}
        />
      </div>

      <GovSecSlot lead subject={{ kind: 'nation', name: nation.name }} />

      <div className="mt-4 px-4">
        <Facts
          items={[
            {
              label: 'Capital',
              value: nation.capital ? (
                <Link className={LINK} href={abroadHref(nation.capital.slug)}>
                  {spoken(nation.capital.name)}
                </Link>
              ) : (
                'None on the map'
              ),
            },
            { label: 'Towns', value: towns.length.toLocaleString('en-GB') },
            { label: 'Residents', value: nation.residents.toLocaleString('en-GB') },
            { label: 'Claimed chunks', value: nation.chunks.toLocaleString('en-GB') },
            ...(banked.length
              ? [
                  {
                    label: 'Town banks',
                    value: (
                      <span className="tabular-nums">
                        {money(treasury)}
                        {banked.length < towns.length ? <span className="text-ink-500"> · {banked.length} of {towns.length} towns</span> : null}
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>

      {/* The nation's own facts first; then where Azania stands with it, which is Azania's to say, not the map's. */}
      <StanceNote className="mx-4 mt-4" nation={nation.name} relation={relation} />

      <GovSecSlot className="mx-4 mt-5" subject={{ kind: 'nation', name: nation.name }} />

      <NationSieges nation={nation.name} />

      {/* Its allies, as far as they're known (./Allies.tsx): who may turn up for it, or for whom it may. */}
      <NationAllies nation={nation.name} />

      <BeliefsSection beliefs={nation.beliefs} towns={towns.length} />

      <NationReach nation={nation.name} />

      {sites.length ? (
        <PanelSection
          flush
          hint={`Sites the server runs and ${spoken(nation.name)} holds, each paying it daily, and each taken, and lost, by siege.`}
          title="Holdings"
        >
          <ul className="divide-y divide-sand-300/70">
            {sites.map((site) => {
              const facts = siteOf(site)!
              return (
                <li key={site.slug}>
                  <Link
                    className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100"
                    href={abroadHref(site.slug)}
                  >
                    <SiteBadge className="h-5 w-5 shrink-0" facts={facts} ring={ring} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
                        {spoken(site.name)}
                      </span>
                      <span className="block truncate text-[13px] text-ink-500">{siteTitle(facts)}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[13px] tracking-[0.04em] text-ink-700 tabular-nums">
                      {incomeWords(facts.income) ?? 'pays nothing'}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          {total > 0 && sites.length > 1 ? (
            <p className="mx-4 mt-1 flex items-baseline justify-between gap-3 border-t border-sand-300 pt-2 text-[15px]">
              <span className="text-ink-500">Together, a day</span>
              <span className="font-mono text-[14px] font-semibold tracking-[0.04em] text-ink-900 tabular-nums">
                ${total.toLocaleString('en-GB')}
              </span>
            </p>
          ) : null}
        </PanelSection>
      ) : null}

      <PanelSection flush title={`Towns · ${towns.length}`}>
        <ul className="divide-y divide-sand-300/70">
          {towns.map((town) => (
            <li key={town.slug}>
              <Link
                className="group flex items-center gap-3 px-4 py-2 transition-colors hover:bg-sand-100"
                href={abroadHref(town.slug)}
              >
                <Swatch className={town.capital ? 'h-3.5 w-3.5 border-2' : undefined} colour={nation.colour} round />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-ink-900 group-hover:text-sea-800">
                    {spoken(town.name)}
                    {town.capital ? <span className={`${EYEBROW} ml-2 align-middle`}>Capital</span> : null}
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

      {articles?.length ? (
        <PanelSection hint="Articles in Azania’s papers that name it." title="In the papers">
          <ArticleLinks articles={articles} emptyNote="" />
        </PanelSection>
      ) : null}

      <NationPeople members={members} nation={nation} />
    </article>
  )
}

/**
 * A nation Azania holds a stance toward that is no longer on the
 * Rulercraft map, fallen, disbanded or renamed: its name, that it's gone,
 * and the stance, which admins and diplomats change or take off the list
 * right here, since the map has nothing else of it to open.
 */
export function GoneNationPanel({ name, relation }: { name: string; relation: Relation }) {
  return (
    <article className="pb-6">
      <PanelHead eyebrow="Nation" title={spoken(name)}>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-500">
          Not on the Rulercraft map just now: it may have fallen, disbanded or taken a new name. Azania’s stance
          toward it stands until it’s changed or taken off the list.
        </p>
      </PanelHead>
      <StanceNote className="mx-4 mt-4" gone nation={name} relation={relation} />
    </article>
  )
}

/** While the Rulercraft map can't be read and nothing of the world is kept: said plainly, and nothing more. */
export function AbroadOffline({ what }: { what: 'town' | 'nation' }) {
  return (
    <article className="px-4 pb-6 pt-4">
      <p className={EYEBROW}>{what === 'town' ? 'A town abroad' : 'A nation'}</p>
      <h1 className="mt-1 font-display text-2xl leading-tight text-sea-950">Not to be seen just now</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-500">
        The rest of the world comes from the Rulercraft map, which isn’t answering, and Azeegle Maps hasn’t a copy of
        it saved yet. Try again in a few minutes.
      </p>
    </article>
  )
}
