import type { Metadata } from 'next'

import { AZEEGLE_ICONS } from '@/components/azeegle/brand'
import { CARD } from '@/components/og/tokens'

/**
 * Azeegle Pass outside its own pages. The link preview is one drawn picture
 * for the pass and for every pass that's shown (public/azeegle/pass-card.png),
 * a static file: a card made per player would be a function call and an
 * image drawn for each, and whose pass it is is in the preview's words
 * anyway.
 */
export const PASS_CARD = { url: '/azeegle/pass-card.png', ...CARD, alt: 'Azeegle Pass: an open book of stamps, each in its own shape and ink.' }

export function passMeta({ title, description, path, index = true }: { title: string; description: string; path: string; index?: boolean }): Metadata {
  return {
    title: { absolute: title },
    description,
    icons: AZEEGLE_ICONS,
    alternates: index ? { canonical: path } : undefined,
    robots: index ? undefined : { index: false, follow: false },
    openGraph: { siteName: 'Azeegle Pass', type: 'website', title, description, url: path, images: [PASS_CARD] },
    twitter: { card: 'summary_large_image', images: [PASS_CARD.url] },
  }
}
