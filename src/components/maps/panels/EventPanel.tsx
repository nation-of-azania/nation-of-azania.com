'use client'

import Link from 'next/link'
import { useMemo, type ReactNode } from 'react'

import { EventStamp } from '@/components/pass/EventStamp'
import type { MapEvent } from '@/maps/data'
import { townOf, wayAbroad } from '@/maps/homes'

import { useMaps } from '../context'
import { HintMark } from '../ui/Hint'
import { ComingClippings, ComingWords, type Coming } from './coming'
import { EventActions, LocalTime, RelativeDay, Survey } from './islands'
import { Facts, PanelHead, PanelSection, PlaceRow } from './shared'
import { AddedBy, TownOf } from './standing'

/**
 * An event's page: when, in the reader's own time, where, who's holding
 * it, and the article announcing it. While the shell shows it before the
 * page arrives, the announcement and the papers are still to come; the
 * event says whether it has an announcement, so its place is kept. The
 * event is the browser's own copy where it has one, as a place's page is.
 */
export function EventPanel({
  event: served,
  article,
  papers,
  stamped,
}: {
  event: MapEvent
  /** The article announcing it, by its title and its address. */
  article: Coming<{ title: string; href: string } | null>
  /** The papers' coverage, drawn. */
  papers: Coming<ReactNode>
  /** How many have its stamp in their Azeegle Pass; still to come while the shell shows the page ahead of itself. */
  stamped?: Coming<number>
}) {
  const { data, world } = useMaps()
  const event = data.events.find((candidate) => candidate.id === served.id) ?? served
  const route = useMemo(() => wayAbroad(event, event.point, world), [event, world])
  const place =
    event.place != null
      ? (data.places.find((candidate) => candidate.id === event.place) ?? null)
      : null
  const sameDay = event.endsAt ? event.endsAt.slice(0, 10) === event.startsAt.slice(0, 10) : true
  return (
    <article className="pb-6">
      <PanelHead
        eyebrow={
          <span className="inline-flex items-center gap-2">
            Event
            <RelativeDay
              className="normal-case tracking-normal text-sea-700"
              iso={event.startsAt}
            />
          </span>
        }
        title={event.title}
      >
        <p className="mt-3 text-base text-ink-900">
          <LocalTime className="font-semibold" iso={event.startsAt} withYear />
          {event.endsAt ? (
            <>
              <span className="text-ink-500"> to </span>
              <LocalTime className="font-semibold" iso={event.endsAt} withYear={!sameDay} />
            </>
          ) : null}
          <HintMark label="About the time" text="In your own time zone, as your browser sets it." />
        </p>
        {event.description ? (
          <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink-700">
            {event.description}
          </p>
        ) : null}
        <Survey className="mt-3" point={event.point} route={route} />
      </PanelHead>

      <div className="mt-4 px-4">
        {/* Where it is: the place's own row below says it, with its pin and kind; here only when there's no place. */}
        <Facts
          items={[
            ...(place ? [] : [{ label: 'Where', value: <TownOf entry={event} none="A point on the map" /> }]),
            { label: 'Host', value: event.host || 'Not named' },
          ]}
        />
        {article === undefined && event.article != null ? (
          <p aria-hidden="true" className="mt-4 border-l-2 border-saffron-400 pl-3 text-[15px]">
            <span className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
              Announced in
            </span>
            <span className="mt-0.5 block font-display text-base leading-snug">
              <ComingWords width="78%" />
            </span>
          </p>
        ) : article ? (
          <p className="az-arrive mt-4 border-l-2 border-saffron-400 pl-3 text-[15px]">
            <span className="font-label text-[11px] uppercase tracking-[0.18em] text-ink-500">
              Announced in
            </span>
            <Link
              className="mt-0.5 block font-display text-base leading-snug text-sea-900 hover:text-sea-700"
              href={article.href}
            >
              {article.title}
            </Link>
          </p>
        ) : null}
        <div className="mt-4">
          <EventActions event={event} />
        </div>
      </div>

      <EventStamp event={event} stamped={stamped} />

      {place ? (
        <PanelSection flush title="The place">
          <PlaceRow place={place} town={townOf(place, data, world)?.name} />
        </PanelSection>
      ) : null}

      <PanelSection title="In the papers">
        {papers === undefined ? <ComingClippings /> : <div className="az-arrive">{papers}</div>}
      </PanelSection>

      <AddedBy className="mt-6 px-4" entry={event} />
    </article>
  )
}
