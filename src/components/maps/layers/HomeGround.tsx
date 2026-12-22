import { boundsOf, outlineToRing, type Bounds } from '@/maps/geo'
import type { TownRef } from '@/maps/homes'
import { GROUND } from '@/maps/palette'

import { boundsTouch, pathOf, type Projection } from './projection'

/** A claim wholly off the page is left out: cut to the page, it would run along its edge. */
const onPage = (projection: Projection, b: Bounds | null) => b !== null && boundsTouch(b, projection.bounds)

/**
 * The claims of a town abroad the reader lives in, in gold while they draw,
 * as Azania's own towns are for whoever draws in them (./TownsLayer.tsx →
 * emphasised): the ground they may draw on. Its own layer, so it's there
 * whether or not the world around it is drawn. No press lands on it.
 */
export function HomeGround({ projection, homes }: { projection: Projection; homes: readonly TownRef[] }) {
  return (
    <g pointerEvents="none">
      {homes.map((town) => (
        <path
          d={town.claims
            .map(outlineToRing)
            .filter((ring) => onPage(projection, boundsOf(ring)))
            .map((ring) => pathOf(projection, ring, true))
            .join('')}
          fill={GROUND.saffron}
          fillOpacity={0.16}
          key={town.slug}
          stroke={GROUND.saffronDeep}
          strokeLinejoin="round"
          strokeWidth={projection.zoom >= 0 ? 3 : 2.5}
        />
      ))}
    </g>
  )
}
