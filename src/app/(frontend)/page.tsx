import type { Metadata, Viewport } from 'next'

import { Front } from '@/components/azeegle/Front'
import { AZEEGLE_CARD, AZEEGLE_ICONS, AZEEGLE_THEME } from '@/components/azeegle/brand'
import { getFrontTowns, getPapers, getRebels } from '@/lib/azeegle'

const DESCRIPTION =
  'The company that keeps Azania: Azeegle Maps, Azeegle Gov, and the latest from the Azania Gazette, The Azanian Times and International.'

export const metadata: Metadata = {
  title: { absolute: 'Azeegle · We keep Azania' },
  description: DESCRIPTION,
  icons: AZEEGLE_ICONS,
  openGraph: {
    siteName: 'Azeegle',
    type: 'website',
    title: 'Azeegle · We keep Azania',
    description: DESCRIPTION,
    url: '/',
    images: [AZEEGLE_CARD],
  },
  twitter: { card: 'summary_large_image', images: [AZEEGLE_CARD.url] },
}

export const viewport: Viewport = { themeColor: AZEEGLE_THEME }

/** Cached for everyone alike, half an hour at a time, and rebuilt when something is published (src/hooks/refreshSite.ts). */
export const revalidate = 1800

/** The site's root is Azeegle's front page: the company, and the nation it keeps. */
export default async function FrontPage() {
  const [papers, towns, rebels] = await Promise.all([getPapers(), getFrontTowns(), getRebels()])
  return <Front papers={papers} rebels={rebels} towns={towns} />
}
