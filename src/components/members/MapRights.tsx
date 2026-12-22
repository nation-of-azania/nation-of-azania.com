import Link from 'next/link'
import { Fragment, Suspense, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import { LinkButton } from '@/components/site/LinkButton'
import type { Homes, HomeTown, Player } from '@/lib/playerPage'
import { MAPS_PATH } from '@/maps/url'

import { CheckMark } from './FormControls'

/**
 * What someone may do on Azeegle Maps, in plain words: one line for each
 * thing, from the map's own rules (src/maps/data.ts → mapRightsOf), and a
 * way to it. The photos of a town abroad are theirs to set by living there,
 * so that line comes with the world, after the page.
 */

const link = 'font-semibold text-saffron-200 underline decoration-saffron-200/40 underline-offset-[3px] transition-colors hover:text-saffron-100 hover:decoration-saffron-100'

function Line({ children, not = false }: { children: ReactNode; not?: boolean }) {
  return (
    <li className={cn('flex gap-3 text-[15px] leading-relaxed', not ? 'text-sand-200' : 'text-sand-50')}>
      {not ? (
        <span aria-hidden="true" className="mt-[11px] h-0.5 w-3.5 shrink-0 bg-sand-200/60" />
      ) : (
        <CheckMark className="mt-[5px] size-3.5 shrink-0 text-saffron-300" />
      )}
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </li>
  )
}

type Named = { name: string; href: string | null }

/** "Ondini", "Ondini and Paris", "Ondini, Paris and Oasis", each a link. */
function Names({ of }: { of: Named[] }) {
  return of.map(({ name, href }, i) => (
    <Fragment key={href ?? name}>
      {i === 0 ? '' : i === of.length - 1 ? ' and ' : ', '}
      {href ? (
        <Link className={link} href={href}>
          {name}
        </Link>
      ) : (
        name
      )}
    </Fragment>
  ))
}

const once = (all: Named[]): Named[] => [...new Map(all.map((each) => [each.href ?? each.name, each])).values()]

async function PhotosAbroad({ homes }: { homes: Promise<Homes> }) {
  const towns = [...(await homes).homes.values()].flatMap((home): HomeTown[] => (home.kind === 'town' ? [home.town] : []))
  if (towns.length === 0) return null
  return (
    <Line>
      Set the photos of <Names of={once([...towns, ...towns.flatMap((town) => (town.nation ? [town.nation] : []))])} />
    </Line>
  )
}

export function MapRights({ player, abroad, className }: { player: Player; abroad: Promise<Homes>; className?: string }) {
  const { rights, drawsIn, mayorOf, names, homes, known } = player
  const its = drawsIn.length === 1 ? 'its photos' : 'their photos'
  // Someone of the town rank who lives in none of Azania's towns as yet.
  const waiting = rights.rank === 'town' && drawsIn.length === 0 && known
  return (
    <section aria-labelledby="on-the-map" className={cn('flex min-w-0 flex-col bg-sea-900 p-6', className)}>
      <h3 className="font-display text-xl text-sand-50" id="on-the-map">
        What you can do on the map
      </h3>
      <ul className="mt-4 flex flex-col gap-3">
        <Line>Look around the whole world: every town, place and road, and who’s playing now</Line>
        {rights.anywhere ? (
          <>
            <Line>Draw places, roads and events anywhere</Line>
            <Line>Set the photos of any town or nation</Line>
          </>
        ) : rights.nation ? (
          <Line>Draw places, roads and events in any of Azania’s towns, and set the photos there</Line>
        ) : drawsIn.length > 0 ? (
          <Line>
            Draw places, roads and events in <Names of={drawsIn} />, and set {its}
          </Line>
        ) : null}
        {rights.staff ? (
          <Line>Write the description of any of Azania’s towns</Line>
        ) : mayorOf.length > 0 ? (
          <Line>
            Write the description of <Names of={mayorOf} />
          </Line>
        ) : null}
        {rights.diplomacy ? <Line>Set where Azania stands with other nations</Line> : null}
        {!rights.anywhere && names.some((name) => !homes.has(name)) ? (
          <Suspense>
            <PhotosAbroad homes={abroad} />
          </Suspense>
        ) : null}
        {!known ? (
          <Line not>We couldn’t check everything just now. Try again in a moment</Line>
        ) : waiting ? (
          <Line not>You can draw in the town you live in once it’s one of Azania’s</Line>
        ) : !rights.nation && drawsIn.length === 0 ? (
          <Line not>Drawing on the map isn’t switched on for you. If you’d like to, ask one of the site’s admins</Line>
        ) : null}
      </ul>
      <div className="mt-auto pt-6">
        <LinkButton className="w-full sm:max-lg:w-auto" href={MAPS_PATH} prefetch={false} variant="gold">
          Open Azeegle Maps
        </LinkButton>
      </div>
    </section>
  )
}
