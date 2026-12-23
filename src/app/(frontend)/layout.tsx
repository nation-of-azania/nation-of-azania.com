import type { Metadata, Viewport } from 'next'
import {
  Alegreya,
  Archivo,
  Courier_Prime,
  Grenze_Gotisch,
  IBM_Plex_Mono,
  IBM_Plex_Serif,
  Marcellus,
  Newsreader,
  Source_Sans_3,
  Stick_No_Bills,
} from 'next/font/google'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'

import { CARD, COLOR } from '@/components/og/tokens'
import { baseVars } from '@/components/styles/slots'
import { SITE_FEED_HREF, SITE_FEED_TITLE } from '@/lib/site'

import './globals.css'

// Headings and article titles: a warm, calligraphic serif with a ledger-book
// feel — the voice of a small nation's gazette.
const alegreya = Alegreya({
  subsets: ['latin'],
  variable: '--font-alegreya',
  display: 'swap',
})

// The wordmark: inscriptional Roman capitals, as cut in stone over a gate.
const marcellus = Marcellus({
  subsets: ['latin'],
  variable: '--font-marcellus',
  display: 'swap',
  weight: '400',
})

const sourceSans = Source_Sans_3({
  subsets: ['latin'],
  variable: '--font-source-sans',
  display: 'swap',
})

// The Azanian Times: Newsreader for headlines and stories, with its optical
// sizes, which cut a headline fine and tight and running text open and
// sturdy from the one file. The italic is a file of its own, downloaded
// only where a writer leans on a word.
const newsreader = Newsreader({
  subsets: ['latin'],
  variable: '--font-newsreader',
  display: 'swap',
  style: ['normal', 'italic'],
  axes: ['opsz'],
  preload: false,
})

// Its small print: desks, dates, names and buttons.
const archivo = Archivo({
  subsets: ['latin'],
  variable: '--font-archivo',
  display: 'swap',
  preload: false,
})

// Its nameplate: the blackletter of a paper that would like to be old. The
// Bold alone, for the paper's name, its desks and the first letter of a
// story. None of the three is preloaded: a preload here would run on every
// page of the site, and no other paper sets a glyph in them.
const grenzeGotisch = Grenze_Gotisch({
  subsets: ['latin'],
  variable: '--font-grenze-gotisch',
  display: 'swap',
  weight: '700',
  preload: false,
})

// International's voice: a rational serif for record titles and its mono
// sibling for document numbers — the typography of a standards body, not of
// Azania. Not preloaded: the Gazette and the Times never set a glyph in them.
const plexSerif = IBM_Plex_Serif({
  subsets: ['latin'],
  variable: '--font-plex-serif',
  display: 'swap',
  weight: ['400', '500', '600'],
  preload: false,
})

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-plex-mono',
  display: 'swap',
  weight: ['400', '500'],
  preload: false,
})

// Cherry Blossom's voice (src/components/styles/blossom): a plump, rounded
// sans for GirlieTown's headlines and labels. Medium, SemiBold and Bold
// only, so a design's regular-weight headline (the Gazette's) falls to
// Medium, where Fredoka is bubbly rather than thin, and its black to Bold.
// Not preloaded: a plain page never sets a glyph in it. Its files are here
// (the Latin of Google's v17, under the OFL beside them), not fetched as the
// site is built like the others': on 22 and 23 December 2026 that fetch, of
// this font alone, failed the whole build.
const fredoka = localFont({
  src: [
    { path: './fonts/Fredoka-500.woff2', weight: '500' },
    { path: './fonts/Fredoka-600.woff2', weight: '600' },
    { path: './fonts/Fredoka-700.woff2', weight: '700' },
  ],
  variable: '--font-fredoka',
  display: 'swap',
  preload: false,
})

// The Azania Gazette (src/components/gazette): Encode Sans, one variable file
// that is a regular text face at its normal width, the titles a little wide
// and the nameplate and the numbers at the widest, 125%. Kept here like
// Fredoka's files, as Google serves the Latin of it (v23, under the OFL
// beside it). Not preloaded from here, since every page of the site would
// be: the Gazette's masthead asks for it early on its own pages
// (src/components/gazette/font.ts).
const encodeSans = localFont({
  src: './fonts/EncodeSans.woff2',
  weight: '400 900',
  declarations: [{ prop: 'font-stretch', value: '75% 125%' }],
  adjustFontFallback: false,
  variable: '--font-encode-sans',
  display: 'swap',
  preload: false,
})

// A typewriter face: Airmail's voice (src/components/styles/airmail), whose
// kickers and tag the Times sets in the Bold, and the underground press's
// running text (src/components/underground), typed through in the Regular
// and Italic. Courier Prime was drawn for reading whole screenplays, so it
// holds up over a long article. Not preloaded, like Fredoka.
const courierPrime = Courier_Prime({
  subsets: ['latin'],
  variable: '--font-courier-prime',
  display: 'swap',
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  preload: false,
})

// The underground press's stencil (src/components/underground), for paper
// names and headlines: the lettering of a wall that says "stick no bills",
// which is what those papers do all night. One weight, and not preloaded:
// no other design sets a glyph in it, so no other page downloads it.
const stickNoBills = Stick_No_Bills({
  subsets: ['latin'],
  variable: '--font-stick-no-bills',
  display: 'swap',
  weight: '800',
  preload: false,
})

const SITE_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Azania',
    template: '%s · Azania',
  },
  description:
    'The Nation of Azania on the Rulercraft realm — the Azania Gazette, official record of its Government, and the independent Azanian Times.',
  icons: { icon: '/favicon.ico' },
  // The site-wide feed, for pages outside a publication (sign-in, the
  // account); a publication's pages name their own feeds first.
  alternates: { types: { 'application/rss+xml': [{ url: SITE_FEED_HREF, title: SITE_FEED_TITLE }] } },
  // Pages of a publication set their own card (src/app/(frontend)/[top]/[[...rest]]/page.tsx);
  // sign-in and a missing page unfurl as the nation itself.
  openGraph: {
    siteName: 'Azania',
    type: 'website',
    images: [{ url: '/og/azania', ...CARD, alt: 'The Nation of Azania' }],
  },
  twitter: { card: 'summary_large_image' },
}

/** The dark blue of the site's own dress beside an embed, for a page that belongs to no paper; a paper's pages say their own. */
export const viewport: Viewport = { themeColor: COLOR.sea800 }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      suppressHydrationWarning
      lang="en"
      className={`${alegreya.variable} ${marcellus.variable} ${sourceSans.variable} ${newsreader.variable} ${archivo.variable} ${grenzeGotisch.variable} ${plexSerif.variable} ${plexMono.variable} ${fredoka.variable} ${courierPrime.variable} ${stickNoBills.variable} ${encodeSans.variable}`}
    >
      {/* The site's base dress (sign-in, the account): its slots sit on the body, and each design's shell sets its own. */}
      <body className="font-body antialiased" style={baseVars()}>
        {children}
      </body>
    </html>
  )
}
