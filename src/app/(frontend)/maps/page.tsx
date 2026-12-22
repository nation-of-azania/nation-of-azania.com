import type { Metadata } from 'next'

import { Front } from '@/components/maps/panels/Front'
import { getMapData, getNationCensus } from '@/lib/maps'

import { mapsMetadata } from './metadata'

/** The front's card shows the whole world, which nothing dates: drawn anew once a week (src/lib/ogMaps.ts). */
export const metadata: Metadata = {
  ...mapsMetadata({
    title: 'Azeegle Maps',
    description:
      'The whole Rulercraft world on one map: every nation and town, who’s online, the sieges and the way there. By Azeegle.',
    path: '/maps',
    updatedAt: null,
  }),
  // The map's own name alone in the tab, without the nation's after it.
  title: { absolute: 'Azeegle Maps' },
}

/** Cached for everyone alike, a quarter of an hour at a time (see ../layout.tsx). */
export const revalidate = 900

/** The map's front: the world at a glance as it's served, the same for everyone; the browser makes it the reader's own (panels/Front.tsx). */
export default async function MapsPage() {
  const [data, census] = await Promise.all([getMapData(), getNationCensus()])
  return <Front census={census} data={data} />
}
