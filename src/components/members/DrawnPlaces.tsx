import Link from 'next/link'
import { Suspense } from 'react'

import { Icon } from '@/components/maps/ui/icons'
import { formatDate } from '@/components/site/format'
import { LinkButton } from '@/components/site/LinkButton'
import type { Drawn, DrawnList } from '@/lib/playerPage'
import { PlaceIcon } from '@/maps/icons'
import { MAPS_PATH } from '@/maps/url'

/**
 * Everything someone drew on the map, newest first, each a way to its own
 * page. The first few stand in the open and the rest behind one press, so a
 * keen mapmaker's page stays a page.
 */

const SHOWN = 8

type TownNames = Promise<Map<string, string>>

/** A town abroad, whose name comes with the world, after the page. */
async function Abroad({ townKey, towns }: { townKey: string; towns: TownNames }) {
  const name = (await towns).get(townKey)
  return name ? ` · ${name}` : null
}

function Row({ item, towns }: { item: Drawn; towns: TownNames }) {
  return (
    <li className="min-w-0 border-b border-sand-300">
      <Link className="group flex items-center gap-4 py-3.5" href={item.href} prefetch={false}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sea-800 text-sand-50 transition-colors group-hover:bg-sea-600">
          {item.category ? (
            <PlaceIcon category={item.category} className="size-5" />
          ) : (
            <Icon className="size-5" name={item.kind === 'road' ? 'road' : 'flag'} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg leading-snug text-sea-950 decoration-sea-700/40 decoration-1 underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">
            {item.name}
          </span>
          <span className="block text-[13px] leading-snug text-ink-500 [overflow-wrap:anywhere]">
            {[item.what, item.town].filter(Boolean).join(' · ')}
            {!item.town && item.townKey ? (
              <Suspense>
                <Abroad townKey={item.townKey} towns={towns} />
              </Suspense>
            ) : null}
            {` · ${formatDate(item.createdAt)}`}
          </span>
        </span>
      </Link>
    </li>
  )
}

const list = 'grid grid-cols-[minmax(0,1fr)] gap-x-10 md:grid-cols-[repeat(2,minmax(0,1fr))]'

export function DrawnPlaces({ drawn, mayDraw, towns }: { drawn: DrawnList; mayDraw: boolean; towns: TownNames }) {
  if (!drawn) {
    return (
      <p className="mt-6 border border-sand-300 bg-sand-100/50 px-6 py-8 text-sm leading-relaxed text-ink-500">
        We couldn’t fetch your places just now. They’re safe on the map; try again in a moment.
      </p>
    )
  }
  if (drawn.count === 0) {
    return (
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-10 gap-y-5 border border-sand-300 bg-sand-100/50 px-6 py-7">
        <div className="flex min-w-0 max-w-xl items-center gap-5">
          <span aria-hidden="true" className="hidden size-12 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-saffron-500 text-saffron-600 sm:flex">
            <Icon className="size-5" name="pin" />
          </span>
          <p className="text-balance text-[15px] leading-relaxed text-ink-700">
            {mayDraw
              ? 'You haven’t drawn anything yet. Add a café, a road or a party to the map and it’ll be kept here.'
              : 'Nothing here yet. Everything you add to the map will be kept here.'}
          </p>
        </div>
        <LinkButton href={MAPS_PATH} prefetch={false} variant={mayDraw ? 'primary' : 'outline'}>
          {mayDraw ? 'Draw something' : 'Look at the map'}
        </LinkButton>
      </div>
    )
  }
  const rest = drawn.items.slice(SHOWN)
  return (
    <div className="mt-6 border-t border-sand-300">
      <ul className={list}>
        {drawn.items.slice(0, SHOWN).map((item) => (
          <Row key={item.key} item={item} towns={towns} />
        ))}
      </ul>
      {rest.length > 0 ? (
        <details className="group/rest">
          <summary className="mt-5 inline-flex cursor-pointer list-none items-center gap-2 border border-sea-700/40 px-5 py-2.5 text-sm font-semibold tracking-wide text-sea-800 transition-colors hover:border-sea-700 hover:bg-sea-100/60 group-open/rest:mb-5 [&::-webkit-details-marker]:hidden">
            <span className="group-open/rest:hidden">Show {rest.length} more</span>
            <span className="hidden group-open/rest:inline">Show fewer</span>
            <Icon className="size-4 transition-transform group-open/rest:rotate-180" name="chevron" />
          </summary>
          <ul className={`${list} border-t border-sand-300`}>
            {rest.map((item) => (
              <Row key={item.key} item={item} towns={towns} />
            ))}
          </ul>
          {drawn.count > drawn.items.length ? (
            <p className="mt-4 text-sm text-ink-500">These are your newest. The rest are on the map.</p>
          ) : null}
        </details>
      ) : null}
    </div>
  )
}
