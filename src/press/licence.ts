/**
 * Licensed foreign press, the rules in code and nothing that reads the
 * database: what a licence can be, what may follow what, and what a firm may
 * call itself. A firm from another nation appears in Azeegle News (the `hub`
 * design), either with articles in its nation's branch or with links to its
 * own website. Azania's staff grant its licence
 * (src/collections/PressLicences.ts); from then on it publishes itself, each
 * article (src/collections/PressSubmissions.ts) and link
 * (src/collections/NewsLinks.ts) at once, and staff may take one down after.
 */

/**
 * What whoever publishes in Azeegle News confirms, each time: nobody reads it
 * first, and the house it appears in is Azeegle's. The server takes nothing
 * without it.
 */
export const VOW = 'I confirm that this says nothing negative about Azeegle directly.'

/** Where a firm publishes. */
export const OUTLETS = {
  azeegle: 'With Azeegle: articles in its nation’s branch of Azeegle News',
  website: 'On its own website: links to it in Azeegle News',
} as const
export type Outlet = keyof typeof OUTLETS

export const LICENCE_STATES = {
  applied: 'Applied: waiting for a decision',
  granted: 'Granted: the firm writes and publishes',
  refused: 'Refused',
  suspended: 'Suspended: nothing new is published; what was published stays up, with a notice',
  withdrawn: 'Withdrawn: its articles and links are taken down',
} as const
export type LicenceState = keyof typeof LICENCE_STATES

/** What each state may become. An application is decided once, and never applied for again under the same record. */
const NEXT: Record<LicenceState, readonly LicenceState[]> = {
  applied: ['granted', 'refused'],
  refused: ['granted'],
  granted: ['suspended', 'withdrawn'],
  suspended: ['granted', 'withdrawn'],
  withdrawn: ['granted'],
}

export const mayBecome = (from: LicenceState, to: LicenceState): boolean => from === to || NEXT[from].includes(to)

/** Decisions the firm must be given a reason for. */
export const needsReason = (state: LicenceState): boolean => state === 'refused' || state === 'suspended' || state === 'withdrawn'

/** States in which what the firm published is there to be read. */
export const isOpen = (state: unknown): state is 'granted' | 'suspended' => state === 'granted' || state === 'suspended'

/** One application or licence at a time for each account, so these hold its place. */
export const holdsPlace = (state: LicenceState): boolean => state === 'applied' || isOpen(state)

export const SUBMISSION_STATES = {
  passed: 'Published',
  returned: 'Taken down by the Government',
  withdrawn: 'Taken down by its writer',
} as const
export type SubmissionState = keyof typeof SUBMISSION_STATES

export const LINK_STATES = {
  passed: 'Shown in Azeegle News',
  removed: 'Taken down by the Government',
  withdrawn: 'Taken down by the firm',
} as const
export type LinkState = keyof typeof LINK_STATES

/**
 * An address as it is kept and shown, or null when it isn't one a reader
 * may be sent to: https, on a public host name, without a user, a password
 * or a port of its own.
 */
export function webAddress(value: unknown): URL | null {
  if (typeof value !== 'string' || value.length > LINK_LENGTHS.url[1] || !URL.canParse(value.trim())) return null
  const url = new URL(value.trim())
  const { hostname } = url
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(hostname) || /\.(?:local|internal|localhost|test|example|invalid|onion)$/.test(hostname)) return null
  return url
}

export const hostOf = (value: unknown): string | null => webAddress(value)?.hostname.replace(/^www\./, '') ?? null

/** Whether an address is on a firm's website: on its host, or one below it, and under its path when it has one (a site at somewhere.com/~firm). */
export function isOnSite(address: URL, website: string | null | undefined): boolean {
  const site = webAddress(website)
  if (!site) return false
  const [host, home] = [address.hostname, site.hostname].map((name) => name.replace(/^www\./, ''))
  const path = site.pathname.replace(/\/+$/, '')
  return (host === home || host.endsWith(`.${home}`)) && (path === '' || address.pathname === path || address.pathname.startsWith(`${path}/`))
}

export const LINK_LENGTHS = { title: [5, 140], line: [0, 240], url: [12, 500] } as const

/** How much a firm may ask of the site, and of whoever reads it. */
export const LIMITS = {
  /** Applications by one account in 30 days. */
  applications: 3,
  /** New articles begun in a day, by one writer. */
  articles: 10,
  /** Articles published in a day, by one writer, changes to a published one counted: each remakes pages. */
  published: 10,
  /** Links put up in a day, by one firm's writer. */
  links: 10,
  /** Pictures uploaded in a day, by one writer, and the size of each. */
  pictures: 20,
  pictureBytes: 4 * 1024 * 1024,
} as const

/** Pictures a firm may upload: photographs, and nothing that can carry a script. */
export const PICTURE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'])

export const LENGTHS = { name: [3, 40], motto: [0, 80], covers: [20, 400], home: [2, 40], people: [2, 300] } as const

/** Letters and digits of any script, and the punctuation of a paper's name; nothing invisible or that turns the line around. */
export const NAME = /^[\p{L}\p{M}\p{N} '’&.,:!?-]+$/u

/** Names that would pass for Azania's own, its papers' or its offices'. */
const OURS = /azani|azeegle|chancell|girlie|government gazette/i

/** Why a firm can't be called this; null when it can. */
export function nameTrouble(name: string, papers: string[] = []): string | null {
  const [least, most] = LENGTHS.name
  if (name.length < least || name.length > most) return `Give the firm a name of ${least} to ${most} characters.`
  if (!NAME.test(name) || !/\p{L}/u.test(name)) return 'Use letters, digits, spaces and simple punctuation.'
  const plain = name.normalize('NFKD').replace(/\p{M}/gu, '')
  const key = (text: string) => text.toLowerCase().replace(/^the\s+/, '').replace(/[^\p{L}\p{N}]/gu, '')
  if (OURS.test(plain) || papers.some((paper) => key(paper) === key(plain))) {
    return 'Choose a name that can’t be taken for one of Azania’s own papers or offices.'
  }
  return null
}

/** "2026/1": how a licence is quoted. */
export const licenceNumber = (licence: { year?: number | null; number?: number | null }): string | null =>
  licence.year && licence.number ? `${licence.year}/${licence.number}` : null

/** Ids of the media used anywhere in a Lexical text's blocks. */
export function mediaIn(content: unknown): number[] {
  const found = new Set<number>()
  const idOf = (value: unknown) => (typeof value === 'number' ? value : (value as { id?: unknown } | null)?.id)
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    for (const [key, value] of Object.entries(node)) {
      if (['image', 'avatar', 'audio', 'model', 'schematic'].includes(key) || (key === 'value' && (node as { type?: unknown }).type === 'upload')) {
        const id = idOf(value)
        if (typeof id === 'number') found.add(id)
      } else walk(value)
    }
  }
  walk(content)
  return [...found]
}

/** Whether a Lexical text says or shows anything at all. */
export function hasSubstance(content: unknown): boolean {
  if (Array.isArray(content)) return content.some(hasSubstance)
  if (!content || typeof content !== 'object') return false
  const node = content as Record<string, unknown>
  if (typeof node.text === 'string' && node.text.trim()) return true
  if (node.type === 'block' || node.type === 'upload') return true
  return hasSubstance(node.children ?? node.root ?? null)
}
