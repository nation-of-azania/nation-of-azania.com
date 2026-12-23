import type { Metadata } from 'next'

import { AZEEGLE_ICONS } from '@/components/azeegle/brand'
import { CARD } from '@/components/og/tokens'

/**
 * Azeegle Business outside its own pages. The link preview is one drawn
 * picture for the register and every company (public/azeegle/business-card.png),
 * a static file: a card made per company would be a function call and an
 * image drawn for each, and the name and motto are in the preview's words
 * anyway.
 */
export const BUSINESS_CARD = { url: '/azeegle/business-card.png', ...CARD, alt: 'Azeegle Business: a street of shopfronts under striped awnings.' }

export function businessMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title: { absolute: title },
    description,
    icons: AZEEGLE_ICONS,
    alternates: { canonical: path },
    openGraph: { siteName: 'Azeegle Business', type: 'website', title, description, url: path, images: [BUSINESS_CARD] },
    twitter: { card: 'summary_large_image', images: [BUSINESS_CARD.url] },
  }
}
