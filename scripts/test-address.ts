/**
 * Checks what follows the site's address (src/lib/address.ts), without a
 * network: nothing is redirected until the site has moved; then the old
 * address sends pages on and leaves the schedules, the API and an open
 * page's own requests alone; and an article's id in the feeds never changes.
 *
 *   pnpm test:address
 */
import { matchHas, prepareDestination } from 'next/dist/shared/lib/router/utils/prepare-destination'
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match'

import { FIRST_ADDRESS, feedId, movedRedirects } from '../src/lib/address'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? '✓' : '✗'} ${what}`)
  if (!ok) failed = true
}

check(movedRedirects(null).length === 0, 'no redirect while the site is at its first address')

const [rule] = movedRedirects('example.com')
/** Where a request ends up, or null when it's answered where it is. */
function sentTo(path: string, host = FIRST_ADDRESS, headers: Record<string, string> = {}): string | null {
  const url = new URL(path, `https://${host}`)
  const params = getPathMatch(rule.source, { strict: true, removeUnnamedParams: true })(url.pathname)
  if (!params) return null
  const request = { headers: { host, ...headers } } as unknown as Parameters<typeof matchHas>[0]
  if (!matchHas(request, {}, rule.has, rule.missing)) return null
  const { newUrl, parsedDestination } = prepareDestination({
    appendParamsToQuery: false,
    destination: rule.destination,
    params,
    query: Object.fromEntries(url.searchParams),
  })
  const query = new URLSearchParams(parsedDestination.query as Record<string, string>).toString()
  return `https://${parsedDestination.hostname}${newUrl.replace(/\?.*$/, '')}${query ? `?${query}` : ''}`
}

check(sentTo('/') === 'https://example.com/', `the front page (${sentTo('/')})`)
check(sentTo('/times/articles/a-story') === 'https://example.com/times/articles/a-story', `an article (${sentTo('/times/articles/a-story')})`)
check(sentTo('/maps/town/bloemfontein') === 'https://example.com/maps/town/bloemfontein', 'a page of the maps')
check(sentTo('/maps?siege=x') === 'https://example.com/maps?siege=x', `a link with a query (${sentTo('/maps?siege=x')})`)
check(sentTo('/feed.xml') === 'https://example.com/feed.xml', 'a feed')
check(sentTo('/apiary') !== null && sentTo('/maps/watchtower') !== null, 'a page that only begins like a path that stays')
for (const path of ['/api/users/login', '/maps/watch', '/maps/sync', '/maps/feed/1700000000000'])
  check(sentTo(path) === null, `${path} answers where it is`)
check(sentTo('/maps/world.json', FIRST_ADDRESS, { 'sec-fetch-site': 'same-origin' }) === null, "an open page's own requests are left alone")
check(sentTo('/maps', FIRST_ADDRESS, { 'sec-fetch-site': 'cross-site' }) !== null, 'a link followed from elsewhere is sent on')
check(sentTo('/maps', 'example.com') === null, 'the new address sends nobody anywhere')
check(sentTo('/maps', 'nation-of-azania-git-main.vercel.app') === null, "nor does a deployment's own address")

check(
  feedId('/gov/articles/x') === 'https://nation-of-azania.vercel.app/gov/articles/x' &&
    feedId('/gov/articles/é') === 'https://nation-of-azania.vercel.app/gov/articles/%C3%A9',
  "an article's id in the feeds stays what readers know it by",
)

process.exit(failed ? 1 : 0)
