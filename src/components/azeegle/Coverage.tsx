import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import type { FrontTown } from '@/lib/azeegle'

import { coverageMap, type CoverageTown } from './coverageMap'
import { halfSun } from './mark'
import { AzeegleWordmark } from './Wordmark'

/**
 * Azeegle Maps on the front page: a company's coverage map, with a lamp lit
 * in every one of Azania's towns. On a wide screen the names are on the map
 * and open the towns; on a phone, where they'd be on top of one another,
 * they're a list under it.
 */

const TOWN =
  'text-azeegle-sky underline decoration-transparent underline-offset-4 transition-colors hover:text-white hover:decoration-azeegle-lamp focus-visible:text-white focus-visible:outline-azeegle-lamp'

/** Where a name hangs from its lamp. */
const SIDE: Record<NonNullable<CoverageTown['side']>, string> = {
  right: 'ml-[0.55rem] -translate-y-1/2',
  left: '-ml-[0.55rem] -translate-x-full -translate-y-1/2',
  below: 'mt-[0.6rem] -translate-x-1/2',
  above: '-mt-[0.7rem] -translate-x-1/2 -translate-y-full',
}

const many = (count: number, one: string, more: string) => `${count.toLocaleString('en-GB')} ${count === 1 ? one : more}`

export function Coverage({ towns }: { towns: FrontTown[] }) {
  const citizens = towns.reduce((sum, town) => sum + town.residents, 0)
  const map = coverageMap(towns)
  const placed = new Set(map.towns.filter((town) => town.side).map((town) => town.slug))
  const unit = map.width / 60
  return (
    <section aria-labelledby="maps" className="bg-azeegle-deep text-white">
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-12 px-6 py-16 md:py-24 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-center">
        <div>
          <AzeegleWordmark className="h-8 w-auto" product="Maps" productClassName="text-azeegle-sky" />
          <h2
            className="mt-7 text-balance font-azeegle text-[2.5rem] font-medium leading-[1.05] tracking-[-0.01em] md:text-5xl"
            id="maps"
          >
            We know the way.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-azeegle-sky">
            Towns, borders and roads all over Rulercraft, and who is out on them right now.
          </p>
          {towns.length ? (
            <p className="mt-4 text-lg leading-relaxed text-azeegle-sky">
              In Azania alone: {many(towns.length, 'town', 'towns')}, {many(citizens, 'citizen', 'citizens')}, all accounted for.
            </p>
          ) : null}
          <Link
            className="mt-8 inline-flex h-12 items-center rounded-full bg-white px-6 font-azeegle text-lg font-medium text-azeegle-sea transition-colors hover:bg-azeegle-glow focus-visible:outline-azeegle-lamp"
            href="/maps"
            prefetch={false}
          >
            Open the map
          </Link>
        </div>

        <div className="min-w-0">
          <div className="relative">
            <svg
              aria-hidden="true"
              className="block w-full overflow-visible"
              viewBox={`0 0 ${map.width} ${map.height}`}
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                className="stroke-azeegle-shoal/45"
                d={map.land}
                fill="none"
                strokeDasharray={`0 ${map.pitch}`}
                strokeLinecap="round"
                strokeWidth={map.pitch * 0.5}
              />
              {map.towns.map((town) => {
                const x = (town.left / 100) * map.width
                const y = (town.top / 100) * map.height
                return (
                  <g key={town.slug}>
                    <circle className="fill-azeegle-deep" cx={x} cy={y} r={unit * 1.05} />
                    <path
                      className="fill-azeegle-lamp"
                      d={halfSun(+x.toFixed(2), +(y + unit * 0.35).toFixed(2), +(unit * 0.8).toFixed(2))}
                    />
                  </g>
                )
              })}
            </svg>
            <ul className="hidden text-[15px] leading-tight md:block">
              {map.towns.map((town) =>
                town.side ? (
                  <li
                    className={cn('absolute whitespace-nowrap', SIDE[town.side])}
                    key={town.slug}
                    style={{ left: `${town.left.toFixed(2)}%`, top: `${town.top.toFixed(2)}%` }}
                  >
                    <Link className={cn('block rounded-sm bg-azeegle-deep px-1', TOWN)} href={`/maps/town/${town.slug}`} prefetch={false}>
                      {town.name}
                    </Link>
                  </li>
                ) : null,
              )}
            </ul>
          </div>
          {towns.length ? (
            <ul
              className={cn(
                'mt-6 flex flex-wrap gap-x-5',
                // On a wide screen, only those the map had no room for.
                placed.size === towns.length && 'md:hidden',
              )}
            >
              {towns.map((town) => (
                <li className={cn(placed.has(town.slug) && 'md:hidden')} key={town.slug}>
                  <Link className={cn('inline-block py-2', TOWN)} href={`/maps/town/${town.slug}`} prefetch={false}>
                    {town.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  )
}
