import type { CompanyWords } from './rules'

/**
 * Azeegle's own companies in the register. Azeegle Holding owns the others
 * and does nothing itself; each thing Azeegle makes that has a name of its
 * own is a company of its own, all of it the Holding's. Migrations write them
 * down (src/migrations), and the development seed. No account keeps them and
 * nobody is named as the Holding's owner until the staff say so: Companies in
 * the admin, or the staff's list at the foot of /business/desk.
 *
 * GovSec's page says nothing of what it does: only cleared staff know.
 */

type Own = Omit<CompanyWords, 'town'> & {
  slug: string
  /** Where its business is on this site, for its page. */
  at: { href: string; label: string } | null
}

/** The Holding kept the address it was registered under, as Azeegle. */
export const HOLDING = {
  name: 'Azeegle Holding',
  slug: 'azeegle',
  motto: 'We keep Azania.',
  about:
    'The Holding makes nothing and sells nothing. It owns the companies that do.\n\nSomebody had to keep a light on that first night, so we did. The lamps, the maps, the presses and the post followed, and one company became several. Nobody has ever asked us to stop.',
  trade: 'holding',
  awning: 'sea',
  sign: 'lantern',
  at: { href: '/', label: 'See everything it owns' },
} as const satisfies Own

export const SUBSIDIARIES = [
  {
    name: 'Azeegle Maps',
    slug: 'azeegle-maps',
    motto: 'You are here. We checked.',
    about: 'The whole world, drawn and kept up to date: every town, every road, every shop with its lights on.\n\nIf you can’t find something on it, it’s being looked into.',
    trade: 'services',
    awning: 'lamp',
    sign: 'key',
    at: { href: '/maps', label: 'Open Azeegle Maps' },
  },
  {
    name: 'Azeegle News',
    slug: 'azeegle-news',
    motto: 'The news from everywhere we look.',
    about: 'A home for the press of other nations. Their firms write what they like and sign for it.\n\nThey also confirm that none of it is unkind about Azeegle. It saves everyone time.',
    trade: 'press',
    awning: 'sky',
    sign: 'book',
    at: { href: '/news', label: 'Read Azeegle News' },
  },
  {
    name: 'The Azanian Times',
    slug: 'the-azanian-times',
    motto: 'Wholly independent. Wholly owned.',
    about: 'Azania’s newspaper, written by Azania’s own people.\n\nThe owner has never told it what to print. The owner has mentioned that it reads every issue.',
    trade: 'press',
    awning: 'deep',
    sign: 'thread',
    at: { href: '/times', label: 'Read the Times' },
  },
  {
    name: 'Azeegle GovSec',
    slug: 'azeegle-govsec',
    motto: 'You’re welcome.',
    about: 'Government security, by appointment to the Government.\n\nWe would love to tell you more.',
    trade: 'services',
    awning: 'plum',
    sign: 'shield',
    at: null,
  },
] as const satisfies readonly Own[]

/** Azeegle's own companies by their address in the register. */
export const OWN = new Map<string, Own>([HOLDING, ...SUBSIDIARIES].map((company) => [company.slug, company]))
