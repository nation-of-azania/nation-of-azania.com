'use client'

import { useMemo, type ReactNode } from 'react'

import type { MapPlace } from '@/maps/data'
import { ringArea } from '@/maps/geo'
import { PLACE_CATEGORIES, PLACE_GROUPS } from '@/maps/registry'
import type { PlaceReviews } from '@/maps/reviews'
import { siteFacts, siteTitle } from '@/maps/sites'
import { townOf, wayAbroad } from '@/maps/homes'

import { Visit, type BooksHere } from '@/components/pass/Visit'

import { useMaps } from '../context'
import { Icon } from '../ui/icons'
import { PlayerName } from '../ui/PlayerName'
import { ComingClippings, type Coming } from './coming'
import { ShopOf } from './Companies'
import { HeaderPhotos } from './Photos'
import { PlaceDisc } from '../ui/PlaceDisc'
import { Building, EventsList, PlaceActions, Survey } from './islands'
import { Rating, Reviews } from './Reviews'
import { Facts, PanelHead, PanelSection } from './shared'
import { AddedBy, Ownership, TownOf } from './standing'

/**
 * A place's page: what it is, where, what it sells and which company's it
 * is (./Companies.tsx), whose (./standing.tsx), its photos,
 * what players say of it (./Reviews.tsx), the events held there, and the
 * papers' coverage. The reviews and the coverage are still to come while the
 * shell shows the page before it arrives. The place is the browser's own
 * copy where it has one, newer than a page cached before the reader's last
 * change.
 */
export function PlacePanel({
  place: served,
  papers,
  reviews,
  stamped,
  books,
}: {
  place: MapPlace
  /** The papers' coverage, drawn. */
  papers: Coming<ReactNode>
  /** What players say of it. */
  reviews: Coming<PlaceReviews>
  /** How many have its stamp in their Azeegle Pass. */
  stamped?: Coming<number>
  /** The stamp books given out here, and the others it's in. */
  books?: Coming<BooksHere>
}) {
  const { data, world } = useMaps()
  const place = data.places.find((candidate) => candidate.id === served.id) ?? served
  // Worked out once: it looks at every spawn on the server.
  const route = useMemo(() => wayAbroad(place, place.point, world), [place, world])
  const ruler = townOf(place, data, world)?.ruler
  const town = data.towns.find((candidate) => candidate.id === place.town) ?? null
  // A place at a held site: the site is named, its bot is no mayor.
  const site = town ? siteFacts(town) : null
  const category = PLACE_CATEGORIES[place.category]
  const events = data.events.filter((event) => event.place === place.id)
  const footprint = place.outline ? Math.round(ringArea(place.outline)) : null

  return (
    <article className="pb-6">
      {/*
        Its photos, where there are any, as a guide's card has them: first, at the very top of the sidebar, under the
        floating search (maps.css → .az-header-photo); on a phone under the name, so the half-open sheet still says
        what the place is. Read in the name's order either way.
      */}
      <div className="flex flex-col">
        <PanelHead
          eyebrow={
            <span className="inline-flex items-center gap-2">
              <PlaceDisc place={place} />
              {category.label}
              {place.town !== null || place.townKey !== null ? (
                <>
                  <span aria-hidden="true">·</span>
                  <TownOf className="normal-case tracking-normal" entry={place} none={null} />
                </>
              ) : null}
              <Rating place={place} reviews={reviews} />
            </span>
          }
          title={place.name}
        >
          {/* Not finished yet: said first, before what it will be; whoever may write its words says when it is. */}
          {place.underConstruction ? <Building className="mt-2" place={place} /> : null}
          {place.description ? (
            <p className="mt-3 text-[15px] leading-relaxed text-ink-700">{place.description}</p>
          ) : null}
          {place.hours ? (
            <p className="mt-3 flex items-start gap-2 text-[15px] leading-snug text-ink-900">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-saffron-600" name="clock" />
              <span className="min-w-0 break-words">
                {/* Its hours are for when it's done: nothing under construction reads as open. */}
                <span className="text-ink-500">{place.underConstruction ? 'Once open ' : 'Open '}</span>
                {place.hours}
              </span>
            </p>
          ) : null}
          <Survey className="mt-3" point={place.point} route={route} y={place.y} />
          {/* For those who may: the way in, right under the name. */}
          <PlaceActions className="mt-3" place={place} />
        </PanelHead>
        <HeaderPhotos
          className="mt-4"
          name={place.name}
          photos={place.photos}
        />
      </div>

      <ShopOf place={place} />

      <Ownership key={`${place.owner}/${place.ownerAsked}/${place.companyOwns ? place.company : ''}/${place.companyAsked}`} place={place} />

      <div className="mt-4 px-4">
        <Facts
          items={[
            { label: 'Kind', value: `${category.label} · ${PLACE_GROUPS[category.group]}` },
            {
              label: site ? 'At' : 'Town',
              value: (
                <>
                  <TownOf entry={place} none="Between towns" />
                  {site ? ` · ${siteTitle(site).toLowerCase()}` : ''}
                </>
              ),
            },
            ...(footprint
              ? [{ label: 'Footprint', value: `${footprint.toLocaleString('en-GB')} blocks²` }]
              : []),
            ...(ruler && !site ? [{ label: 'Mayor', value: <PlayerName name={ruler} /> }] : []),
          ]}
        />
      </div>

      <Visit azeegles={Boolean(reviews?.azeegles)} books={books} place={place} stamped={stamped} />

      <Reviews key={place.id} place={place} reviews={reviews} />

      <PanelSection flush title="Events here">
        <EventsList emptyNote="Nothing held here yet." ids={events.map((event) => event.id)} />
      </PanelSection>

      <PanelSection title="In the papers">
        {papers === undefined ? <ComingClippings /> : <div className="az-arrive">{papers}</div>}
      </PanelSection>

      <AddedBy className="mt-6 px-4" entry={place} />
    </article>
  )
}
