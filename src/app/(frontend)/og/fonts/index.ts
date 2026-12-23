import { readFile } from 'node:fs/promises'

import { FACE } from '@/components/og/tokens'

/**
 * The faces the link-preview cards are set in (src/components/og), as
 * Satori wants them: TTF buffers, one per weight. Static instances of the
 * site's own Google fonts, committed beside this file (see LICENSE.md), since
 * Satori reads neither woff2 nor next/font. Kept to the weights the cards
 * use: Encode Sans in four widths for the Gazette, Grenze Gotisch for the
 * Times' nameplate over Newsreader and Archivo, Plex Serif Medium for the
 * registry's, Fredoka in the weights Cherry Blossom sets, Courier Prime for
 * Airmail's postmark (Bold) and the underground press, Stick No Bills for
 * that press's headlines, regular Alegreya for the nation's own card, and
 * the label faces beside them.
 *
 * The files are referenced through `new URL(…, import.meta.url)`, which the
 * bundler resolves to the built output, so the route works from `next build`
 * as well as from the source tree.
 */
export type CardFont = {
  name: string
  data: ArrayBuffer
  weight: 400 | 500 | 600 | 700 | 800 | 900
  style: 'normal'
}

const FILES: { name: string; weight: CardFont['weight']; url: URL }[] = [
  { name: FACE.encodeSans, weight: 400, url: new URL('./EncodeSans-Regular.ttf', import.meta.url) },
  { name: FACE.encodeSans, weight: 700, url: new URL('./EncodeSans-Bold.ttf', import.meta.url) },
  { name: FACE.encodeSansWide, weight: 800, url: new URL('./EncodeSans-SemiExpanded-ExtraBold.ttf', import.meta.url) },
  { name: FACE.encodeSansWidest, weight: 800, url: new URL('./EncodeSans-Expanded-ExtraBold.ttf', import.meta.url) },
  { name: FACE.encodeSansWidest, weight: 900, url: new URL('./EncodeSans-Expanded-Black.ttf', import.meta.url) },
  { name: FACE.encodeSansNarrow, weight: 800, url: new URL('./EncodeSans-Condensed-ExtraBold.ttf', import.meta.url) },
  { name: FACE.alegreya, weight: 400, url: new URL('./Alegreya-Regular.ttf', import.meta.url) },
  { name: FACE.grenzeGotisch, weight: 700, url: new URL('./GrenzeGotisch-Bold.ttf', import.meta.url) },
  { name: FACE.newsreader, weight: 400, url: new URL('./Newsreader-Regular.ttf', import.meta.url) },
  { name: FACE.newsreader, weight: 700, url: new URL('./Newsreader-Bold.ttf', import.meta.url) },
  { name: FACE.archivo, weight: 400, url: new URL('./Archivo-Regular.ttf', import.meta.url) },
  { name: FACE.archivo, weight: 700, url: new URL('./Archivo-Bold.ttf', import.meta.url) },
  { name: FACE.sourceSans, weight: 400, url: new URL('./SourceSans3-Regular.ttf', import.meta.url) },
  { name: FACE.sourceSans, weight: 600, url: new URL('./SourceSans3-SemiBold.ttf', import.meta.url) },
  { name: FACE.plexSerif, weight: 500, url: new URL('./IBMPlexSerif-Medium.ttf', import.meta.url) },
  { name: FACE.plexMono, weight: 400, url: new URL('./IBMPlexMono-Regular.ttf', import.meta.url) },
  { name: FACE.plexMono, weight: 500, url: new URL('./IBMPlexMono-Medium.ttf', import.meta.url) },
  { name: FACE.fredoka, weight: 500, url: new URL('./Fredoka-Medium.ttf', import.meta.url) },
  { name: FACE.fredoka, weight: 600, url: new URL('./Fredoka-SemiBold.ttf', import.meta.url) },
  { name: FACE.courierPrime, weight: 400, url: new URL('./CourierPrime-Regular.ttf', import.meta.url) },
  { name: FACE.courierPrime, weight: 700, url: new URL('./CourierPrime-Bold.ttf', import.meta.url) },
  { name: FACE.stickNoBills, weight: 800, url: new URL('./StickNoBills-ExtraBold.ttf', import.meta.url) },
]

const toArrayBuffer = (buffer: Buffer): ArrayBuffer =>
  buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer

let loading: Promise<CardFont[]> | null = null

/** Every card font, read once per process and shared by every card after. */
export function loadCardFonts(): Promise<CardFont[]> {
  loading ??= Promise.all(
    FILES.map(async ({ url, ...font }) => ({
      ...font,
      style: 'normal' as const,
      data: toArrayBuffer(await readFile(url)),
    })),
  ).catch((error: unknown) => {
    // A failed read is not cached: the next card tries again.
    loading = null
    throw error
  })
  return loading
}
