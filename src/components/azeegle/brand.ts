import { CARD } from '@/components/og/tokens'

/**
 * Azeegle outside its own pages: the tab's icon, the browser's colour and
 * the link preview. All static files (public/azeegle), so none of them
 * costs a function call. The papers keep the crest's favicon.
 */

/** The front page's and the maps' icon: the symbol on its tile, and the same as a picture for a phone's home screen. */
export const AZEEGLE_ICONS = {
  icon: [
    { url: '/azeegle/icon.svg', type: 'image/svg+xml' },
    { url: '/azeegle/icon-48.png', type: 'image/png', sizes: '48x48' },
  ],
  apple: { url: '/azeegle/apple-icon.png', sizes: '180x180' },
}

/** The brand's blue (globals.css → --color-azeegle-sea). */
export const AZEEGLE_THEME = '#0f5f93'

/** The front page's preview: the town, drawn once from the page itself. */
export const AZEEGLE_CARD = { url: '/azeegle/card.png', ...CARD, alt: 'Azeegle. We keep Azania.' }
