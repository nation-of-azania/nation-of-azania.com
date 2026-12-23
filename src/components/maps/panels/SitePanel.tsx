import { awayOf } from '@/maps/abroad'
import { spoken, townFit, type MapTown } from '@/maps/data'
import { incomeWords, resourceWords, siteTerms, siteTitle, type SiteFacts } from '@/maps/sites'
import type { Article } from '@/payload-types'

import { SiteBadge } from '../layers/SiteMark'
import { Icon } from '../ui/icons'
import { About } from './About'
import { ComingClippings, type Coming } from './coming'
import { Survey } from './islands'
import { AzaniaLink } from './ours'
import { AwayParts, partsWords } from './parts'
import { HeaderPhotos } from './Photos'
import { TownReach } from './reach'
import { aboutOurs, ArticleLinks, Facts, PanelHead, PanelSection } from './shared'
import { TownSiege } from './sieges'
import { EmptyNote, PlacesHere } from './standing'

/**
 * A held site's page: its photos at the head, as a town's (./Photos.tsx);
 * what it is and what it pays the nation, the way
 * there, its terms said kindly, its outposts, places and events, and what
 * the papers have written about it. No ruler's head, residents or growth
 * chart: the ruler is the server's bot, nobody lives there, and the claims
 * never grow. A site is nobody's `/t spawn` either, so the way there is
 * the nearest town's spawn and the walk, as for any spot on the map.
 * Drawn by the shell the moment the site is opened, with its record and
 * the papers still to come (./coming.tsx).
 */
export function SitePanel({
  town,
  facts,
  record,
  articles,
}: {
  town: MapTown
  facts: SiteFacts
  record: Coming<{ about: string | null } | null>
  articles: Coming<Article[]>
}) {
  const away = awayOf(town.parts)
  const main = townFit(town)
  const title = siteTitle(facts)
  const pays = incomeWords(facts.income)
  const produces = facts.kind === 'quarry' ? resourceWords(facts.resource) : null
  // The head says what it pays; the terms needn't again.
  const terms = siteTerms(facts, { pays: false })
  // Undefined while it's on its way; the foot of the page says what there's none of (EmptyNote).
  const about = record === undefined ? undefined : (record?.about ?? null)
  const unwritten = articles !== undefined && articles.length === 0

  return (
    <article className="pb-6">
      {/* Its photos, as a town's: above the name in the sidebar, under it on a phone. */}
      <div className="flex flex-col">
        <PanelHead
          eyebrow={
            <span className="inline-flex items-center gap-2">
              <SiteBadge className="h-5 w-5" facts={facts} />
              {title}
              <span aria-hidden="true">·</span>
              <span>
                held by <AzaniaLink head />
              </span>
            </span>
          }
          title={spoken(town.name)}
        >
          {/* What it pays, as the figure that matters: the treasury's line. */}
          <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
            {pays ? (
              <>
                <span className="font-body text-2xl font-semibold leading-none text-saffron-600 tabular-nums">
                  ${facts.income!.toLocaleString('en-GB')}
                </span>
                <span className="text-[15px] text-ink-500">a day to the nation that holds it</span>
              </>
            ) : (
              <span className="text-[15px] text-ink-500">What it pays isn’t recorded.</span>
            )}
          </p>
          {town.home ? (
            <Survey
              className="mt-3"
              fit={main}
              fitLabel="Fit to the site"
              hint="A site has no spawn of its own: that is the nearest town’s, and the walk from it."
              point={town.home}
              y={64}
            />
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
            { label: 'What it is', value: title },
            ...(produces ? [{ label: 'Produces', value: produces.adjective }] : []),
            {
              label: 'Held by',
              // Towny's name for the nation, when it isn't Azania's own.
              value:
                town.nation && town.nation.toLowerCase() !== 'azania' ? (
                  <>
                    <AzaniaLink />, as {spoken(town.nation)} in Towny
                  </>
                ) : (
                  <AzaniaLink />
                ),
            },
            {
              label: 'Extent',
              value: `${town.chunks.toLocaleString('en-GB')} chunks${partsWords(away)}`,
            },
          ]}
        />
      </div>

      <PanelSection title="Terms">
        <div className="space-y-1.5 text-[15px] leading-relaxed text-ink-700">
          {terms.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        {/* The map's own words, exactly, folded: the terms above say the same more kindly. */}
        {facts.note ? (
          <details className="group mt-2 text-[13px]">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500 [&::-webkit-details-marker]:hidden">
              As the map puts it
              <Icon className="h-3 w-3 transition-transform group-open:rotate-180 motion-reduce:transition-none" name="chevron" />
            </summary>
            <p className="mt-1.5 italic leading-relaxed text-ink-500">“{facts.note}”</p>
          </details>
        ) : null}
      </PanelSection>

      <AwayParts away={away} from={town.home} of="site" town={town.name} />

      {/* Staff, and whoever an admin gave the site (as a town's mayor), may write a few lines: how it was taken, what's built there. */}
      <About about={about} of={aboutOurs(town)} lines={2} />

      <PlacesHere town={{ id: town.id, key: town.townyId }} />

      {unwritten ? null : (
        <PanelSection title="In the papers">
          {articles === undefined ? (
            <ComingClippings />
          ) : (
            <div className="az-arrive">
              <ArticleLinks articles={articles} emptyNote="Nothing written about the site yet." />
            </div>
          )}
        </PanelSection>
      )}

      <EmptyNote about={about} papers={unwritten} town={town} />

      <TownReach home={town.home} nation={town.nation} town={town.name} />
    </article>
  )
}
