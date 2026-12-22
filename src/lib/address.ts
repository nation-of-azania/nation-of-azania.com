/**
 * The site's address, and the one it had first. Links, previews and feeds
 * take the address from the project's production domain at build time
 * (scripts/vercel-build.mjs → NEXT_PUBLIC_SERVER_URL), so a new domain needs
 * nothing changed for them; what does is here. Read by next.config.ts, so it
 * imports nothing. Checked by scripts/test-address.ts; the steps of a move
 * are in the README (Deploying → Moving to another address).
 */

/** Where the site began. Vercel keeps it for the project for as long as the project keeps its name. */
export const FIRST_ADDRESS = 'nation-of-azania.vercel.app'

/**
 * The domain the site has moved to, or null while it's still at its first
 * address. Set it only once that domain answers with this site: from then on
 * everyone who comes to the old address is sent on.
 */
export const MOVED_TO: string | null = null

/** Paths that go on answering at the old address: the schedules' (Vercel's own follows no redirect), and what pages and accounts ask in the background. */
const STAYS = ['api', 'maps/watch', 'maps/sync', 'maps/feed']

type Redirect = {
  source: string
  destination: string
  permanent: boolean
  has: { type: 'host'; value: string }[]
  missing: { type: 'header'; key: string; value: string }[]
}

/**
 * Old address → new, path and query kept. A page already open at the old
 * address goes on working (its own requests are left alone: sent on, they
 * would be another site's, and the browser would refuse the answers). Not
 * permanent: browsers keep a permanent redirect for good, so it couldn't be
 * taken back.
 */
export const movedRedirects = (to: string | null = MOVED_TO): Redirect[] =>
  to
    ? [
        {
          source: `/:path((?!(?:${STAYS.join('|')})(?:/|$)).*)`,
          destination: `https://${to}/:path`,
          permanent: false,
          has: [{ type: 'host', value: FIRST_ADDRESS.replaceAll('.', '\\.') }],
          missing: [{ type: 'header', key: 'sec-fetch-site', value: 'same-origin' }],
        },
      ]
    : []

/** How the site names itself to the Rulercraft map when it reads it, with where to find it. */
export const USER_AGENT = `AzaniaMaps (+https://${MOVED_TO ?? FIRST_ADDRESS}/maps)`

/**
 * An article's id in the RSS feeds: its link as it was at the first address,
 * wherever the site is now. Feed readers and Discord's RSS bots know an
 * article by its id, and would post every one of them again if it changed.
 */
export const feedId = (path: string): string => new URL(path, `https://${FIRST_ADDRESS}`).href
