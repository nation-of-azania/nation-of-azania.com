'use client'

import type { CensusPoint } from '@/lib/maps'
import type { MapData } from '@/maps/data'

import { useMaps } from '../context'
import type { Coming } from './coming'
import { HomePanel } from './HomePanel'
import { NationFront } from './NationFront'
import { WorldFront } from './WorldFront'

/**
 * The map's front, whoever's map it is (../viewer.ts): the whole server's
 * for a visitor, their own nation's for a player of another, and Azania's
 * own (./HomePanel.tsx) for an Azanian. The page is cached and the same
 * for everyone, so it's the visitor's that the server renders; the rest is
 * chosen here, in the browser, once it knows who's looking.
 */
export function Front({ data, census }: { data: MapData; census: Coming<CensusPoint[]> }) {
  const { viewer } = useMaps()
  if (viewer.kind === 'azania') return <HomePanel census={census} data={data} />
  // A nation is drawn from the world's reading: until that comes, its front has its shape and name.
  if (viewer.kind === 'nation') return <NationFront name={viewer.name} slug={viewer.slug} />
  return <WorldFront />
}
