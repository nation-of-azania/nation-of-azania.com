'use client'

import Link from 'next/link'

import { homeNationOf, sameNation, worldSlug } from '@/maps/abroad'
import { spoken, type MapTown } from '@/maps/data'
import { settlements } from '@/maps/sites'
import { townHref } from '@/maps/url'

import { useMaps } from '../context'
import { Swatch } from '../ui/Swatch'
import { ComingWords, type Coming } from './coming'
import { HeadNation, ItsNation, NationLink, type NamedNation } from './nation'
import { LINK } from './shared'

/**
 * What Azania's own towns and sites say of their nation, as the pages
 * abroad say it of theirs (./nation.tsx). The map's own data has the
 * nation's name, towns and people, so its links are in the page from the
 * start; its colour and its capital are the world's to say, and come with
 * it. Nothing is asked of the server for them.
 */

/** Azania by its Towny name, and its page. The colour isn't known until the world comes. */
function useAzania(): NamedNation {
  const { data, world } = useMaps()
  const name = homeNationOf(data.towns)
  return {
    name: name ?? 'Azania',
    slug: name ? worldSlug(name) : null,
    colour: name ? world?.reading.nations.find((nation) => sameNation(nation.name, name))?.colour : null,
  }
}

/** Azania's capital; undefined while the world that says so is on its way, null when it names none or can't be read. */
function useCapital(): Coming<{ name: string; href: string } | null> {
  const { data, world, worldStatus } = useMaps()
  if (!world) return worldStatus === 'down' ? null : undefined
  const home = homeNationOf(data.towns)
  const seat = world.reading.nations.find((nation) => sameNation(nation.name, home))?.capital
  const town = seat ? data.towns.find((candidate) => sameNation(candidate.name, seat.town)) : null
  return town ? { name: town.name, href: townHref(town.slug) } : null
}

/**
 * The nation Towny has a town of ours in: Azania, but for a town the
 * settings list by name, whose own nation has a page only while it has
 * other towns on the map.
 */
function useNationOf(town: Pick<MapTown, 'nation'>): (NamedNation & { azania: boolean }) | null {
  const { world } = useMaps()
  const azania = useAzania()
  if (!town.nation) return null
  if (sameNation(town.nation, azania.name)) return { ...azania, azania: true }
  const other = world?.nations.find((nation) => sameNation(nation.name, town.nation))
  return { name: town.nation, slug: other?.slug ?? null, colour: other?.colour, azania: false }
}

/** The line over a town's name: what it is, and its nation. */
export function OurTownHead({ town }: { town: MapTown }) {
  const nation = useNationOf(town)
  const capital = useCapital()
  return (
    <span className="inline-flex items-center gap-2">
      <Swatch className={nation && nation.colour === undefined ? 'invisible' : undefined} colour={nation?.colour} round />
      {nation?.azania && capital?.href === townHref(town.slug) ? 'Capital' : 'Town'}
      <span aria-hidden="true">·</span>
      {nation ? <HeadNation nation={nation} /> : <span>of no nation</span>}
    </span>
  )
}

/** Its nation, among a town's facts. */
export function OurTownNation({ town }: { town: MapTown }) {
  const nation = useNationOf(town)
  return nation ? <NationLink nation={nation} /> : 'None'
}

/** Its nation in a section, as a town abroad has it; nothing for a town that isn't in Azania's own. */
export function OurNation({ town }: { town: MapTown }) {
  const { data } = useMaps()
  const nation = useNationOf(town)
  const capital = useCapital()
  if (!nation?.azania) return null
  const towns = settlements(data.towns)
  return (
    <ItsNation
      capital={capital}
      isCapital={capital?.href === townHref(town.slug)}
      nation={{ ...nation, towns: towns.length, residents: towns.reduce((sum, other) => sum + other.residents, 0) }}
    />
  )
}

/** Azania, linked: in the head of a site it holds, or among its facts. */
export function AzaniaLink({ head = false, swatch }: { head?: boolean; swatch?: boolean }) {
  const nation = useAzania()
  return head ? <HeadNation nation={nation} /> : <NationLink nation={nation} swatch={swatch} />
}

/** Azania's capital, on its own page. */
export function OurCapital({ className }: { className?: string }) {
  const capital = useCapital()
  return (
    <p className={className}>
      Its capital{' '}
      {capital === undefined ? (
        <ComingWords width="4rem" />
      ) : capital ? (
        <>
          is{' '}
          <Link className={LINK} href={capital.href}>
            {spoken(capital.name)}
          </Link>
        </>
      ) : (
        'isn’t known just now'
      )}
    </p>
  )
}
