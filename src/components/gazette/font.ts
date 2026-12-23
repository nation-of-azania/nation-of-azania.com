/**
 * Encode Sans, the Gazette's one typeface, as a file to preload. next/font
 * preloads for a whole route, and every paper of the site is served by the
 * same one (src/app/(frontend)/[top]), so the root layout only declares the
 * font (`--font-encode-sans`) and the Gazette's masthead preloads it
 * (./Masthead.tsx), on its own pages alone. The bundler gives this address
 * and the one in the font's @font-face from the same file, so they are the
 * same; that holds only without next/font's own fallback metrics
 * (`adjustFontFallback`), which would name the file differently.
 * gazette.css has a fallback instead.
 */
export const ENCODE_SANS = new URL('../../app/(frontend)/fonts/EncodeSans.woff2', import.meta.url).href
