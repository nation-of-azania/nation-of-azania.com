import type { Metadata } from 'next'

import { HomePanel } from '@/components/maps/panels/HomePanel'
import { getMapData, getNationCensus } from '@/lib/maps'

import { mapsMetadata } from './metadata'

/** The front's card shows the heartland with every town's claims, so it turns over with the latest town reading. */
export async function generateMetadata(): Promise<Metadata> {
  const data = await getMapData()
  const latest = data.towns.map((town) => town.updatedAt).sort().at(-1)
  return {
    ...mapsMetadata({
      title: 'Azeegle Maps',
      description: 'Towns, nations, places, roads and events on the Rulercraft map, by Azeegle.',
      path: '/maps',
      updatedAt: latest,
    }),
    // The map's own name alone in the tab, without the nation's after it.
    title: { absolute: 'Azeegle Maps' },
  }
}

/** Cached for everyone alike, a quarter of an hour at a time (see ../layout.tsx). */
export const revalidate = 900

/** The map's front: the nation at a glance, what's on, the towns. */
export default async function MapsPage() {
  const [data, census] = await Promise.all([getMapData(), getNationCensus()])
  return <HomePanel census={census} data={data} />
}
