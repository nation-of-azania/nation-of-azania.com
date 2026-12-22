import config from '@payload-config'
import type { Metadata, Viewport } from 'next'
import { after } from 'next/server'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'

import { AZEEGLE_ICONS, AZEEGLE_THEME } from '@/components/azeegle/brand'
import { MapsShell } from '@/components/maps/MapsShell'
import { CARD } from '@/components/og/tokens'
import { getMapData } from '@/lib/maps'
import { syncIfStale } from '@/lib/towns'

/**
 * Azeegle Maps (/maps): the map fills the viewport, and the pages beneath
 * this layout — the front, a town, a place, a road, an event — render into
 * its panel. The pages are the same for everyone and cached, regenerated
 * a quarter of an hour after they're last asked for (and at once after
 * someone draws, see ./revalidate, after a change to the diplomacy, and
 * when the watch sees Azania's towns change, src/lib/towns.ts): what moves
 * by the minute, the players and the war, the browser fetches itself, and
 * every regeneration is the server's compute, which the free plan meters.
 * The visitor's own drawing rights are fetched in the browser. Each regeneration has the towns re-read from the Rulercraft
 * map, after answering, if the last reading is a quarter of an hour old.
 */

export const revalidate = 900

/**
 * The viewer's appearance setting (src/components/maps/hooks.ts →
 * useAppearance), read before the first paint: dark when they chose it,
 * or when they left it to the map and the address opens the war view, so
 * the panels never flash sand before turning dark. The shell takes over
 * once it has hydrated (maps.css reads both attributes).
 */
const APPEARANCE_SCRIPT =
  "(function(){try{var s=localStorage.getItem('az-maps-appearance');var w=/[?&]layers=[^&]*\\bwar\\b/.test(location.search);if(s==='dark'||(s!=='light'&&w))document.documentElement.setAttribute('data-az-theme','dark');else if(s==='light')document.documentElement.setAttribute('data-az-theme','light')}catch(e){}})()"

export const metadata: Metadata = {
  title: { absolute: 'Azeegle Maps', template: '%s · Azeegle Maps' },
  description: 'The whole Rulercraft world on one map: every nation and town, who’s online, the sieges and the way there. By Azeegle.',
  icons: AZEEGLE_ICONS,
  openGraph: {
    siteName: 'Azeegle Maps',
    type: 'website',
    images: [{ url: '/og/maps', ...CARD, alt: 'Azeegle Maps' }],
  },
}

export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

export default async function MapsLayout({ children }: { children: ReactNode }) {
  const data = await getMapData()
  // Never fails the page, nor a build that prerenders it without a database.
  after(() =>
    getPayload({ config })
      .then(syncIfStale)
      .catch(() => {}),
  )
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
      <MapsShell data={data}>{children}</MapsShell>
    </>
  )
}
