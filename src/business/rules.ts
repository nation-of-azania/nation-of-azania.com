/**
 * Azeegle Business: the register of companies, for the roleplay alone. A
 * company has a name, a trade, a shopfront, owners (players, or other
 * companies) and people who work there, and its shops on Azeegle Maps.
 * Nothing is bought or sold here and no share has a price: who owns how much
 * is a word between players.
 *
 * What the server and the browser both need to know, pure; tested by
 * `pnpm test:business`. The server's part is src/lib/business.ts.
 */

export const BUSINESS_PATH = '/business'
export const DESK_PATH = `${BUSINESS_PATH}/desk`
export const companyHref = (slug: string) => `${BUSINESS_PATH}/${encodeURIComponent(slug)}`

export const TRADES = {
  food: 'Food & drink',
  farming: 'Farming & animals',
  mining: 'Mining & quarrying',
  timber: 'Wood & timber',
  building: 'Building & design',
  tools: 'Tools & armour',
  magic: 'Potions & enchanting',
  goods: 'General goods',
  fashion: 'Fashion & decoration',
  transport: 'Transport & roads',
  press: 'Press & books',
  leisure: 'Leisure & hospitality',
  services: 'Services',
  holding: 'Owning other companies',
  other: 'Something else',
} as const
export type Trade = keyof typeof TRADES

/** The awning over the shopfront. */
export const AWNINGS = {
  sea: 'Sea blue',
  lamp: 'Lamp yellow',
  sky: 'Sky blue',
  deep: 'Deep blue',
  coral: 'Coral',
  blossom: 'Blossom',
  leaf: 'Leaf green',
  clay: 'Clay',
  plum: 'Plum',
} as const
export type Awning = keyof typeof AWNINGS

/** What stands in its window. */
export const SIGNS = {
  sun: 'Sun',
  bread: 'Bread',
  cup: 'Cup',
  wheat: 'Wheat',
  fish: 'Fish',
  egg: 'Egg',
  pickaxe: 'Pickaxe',
  gem: 'Gem',
  axe: 'Axe',
  log: 'Log',
  brick: 'Bricks',
  hammer: 'Hammer',
  sword: 'Sword',
  shield: 'Shield',
  bottle: 'Bottle',
  book: 'Book',
  lantern: 'Lantern',
  flower: 'Flower',
  thread: 'Needle and thread',
  cart: 'Minecart',
  chest: 'Chest',
  key: 'Key',
} as const
export type Sign = keyof typeof SIGNS

export const isTrade = (value: unknown): value is Trade => typeof value === 'string' && Object.hasOwn(TRADES, value)
export const isAwning = (value: unknown): value is Awning => typeof value === 'string' && Object.hasOwn(AWNINGS, value)
export const isSign = (value: unknown): value is Sign => typeof value === 'string' && Object.hasOwn(SIGNS, value)

/**
 * `registered`: public, from the moment it's founded; `closed`: out of
 * business, by its keeper, and still in the register; `struck`: taken out of
 * the register by the Government, and nobody sees it any more.
 */
export const STATES = ['registered', 'closed', 'struck'] as const
export type State = (typeof STATES)[number]
export const isPublic = (state: unknown): state is 'registered' | 'closed' => state === 'registered' || state === 'closed'

export const NAME_MAX = 48
export const MOTTO_MAX = 90
export const ABOUT_MAX = 900
export const ROLE_MAX = 40
export const REASON_MAX = 300
/** Companies someone may found in a day, and keep in all. */
export const FOUNDED_MAX = 3
export const KEPT_MAX = 10
/** How long a new company is still wet ink: its keeper may change its name or take it out of the register again. */
export const FRESH_MS = 86_400_000
export const isFresh = (registeredAt: string | null | undefined): boolean => Boolean(registeredAt && Date.now() - Date.parse(registeredAt) < FRESH_MS)
/** Owners and people of one company together. */
export const TIES_MAX = 30

/** What a keeper writes of a company. The name is the register's: after its first day only the Government changes it. */
export type CompanyWords = {
  name: string
  motto: string | null
  about: string | null
  trade: Trade
  awning: Awning
  sign: Sign
  /** The town it's at home in, by its name on the Rulercraft map, in any nation; none for a company of no fixed home. */
  town: string | null
}

/** One line: no line breaks, control or invisible characters, single spaces. */
export const line = (value: unknown): string =>
  typeof value === 'string' ? value.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim() : ''
/** Running text: its line breaks kept, at most one empty line between. */
export const prose = (value: unknown): string =>
  typeof value === 'string'
    ? value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/(?!\n)[\p{Cc}\p{Cf}]/gu, '').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    : ''

/** The first thing wrong with what was written, by its field, or the words as they'll be kept. */
export function readWords(sent: Record<string, unknown>): { words: CompanyWords } | { field: keyof CompanyWords; message: string } {
  const name = line(sent.name)
  if (name.length < 3) return { field: 'name', message: 'A company’s name has at least three characters.' }
  if (name.length > NAME_MAX) return { field: 'name', message: `A company’s name has at most ${NAME_MAX} characters.` }
  if (!nameKey(name)) return { field: 'name', message: 'A company’s name needs letters or numbers.' }
  const motto = line(sent.motto)
  if (motto.length > MOTTO_MAX) return { field: 'motto', message: `At most ${MOTTO_MAX} characters.` }
  const about = prose(sent.about)
  if (about.length > ABOUT_MAX) return { field: 'about', message: `At most ${ABOUT_MAX} characters.` }
  if (!isTrade(sent.trade)) return { field: 'trade', message: 'Say what kind of business it is.' }
  if (!isAwning(sent.awning)) return { field: 'awning', message: 'Choose a colour for the awning.' }
  if (!isSign(sent.sign)) return { field: 'sign', message: 'Choose what stands in the window.' }
  const town = line(sent.town).replace(/ /g, '_')
  if (town.length > 40) return { field: 'town', message: 'That isn’t a town’s name.' }
  return { words: { name, motto: motto || null, about: about || null, trade: sent.trade, awning: sent.awning, sign: sent.sign, town: town || null } }
}

/** A name as two companies may not share it: "Sun-Well Bakery" and "sunwell bakery" are one. */
export const nameKey = (name: string): string => name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Names that would pass for Azeegle's, the Government's or one of their papers': nobody reads a name before it's registered, so only an admin gives one. */
export const isReserved = (name: string): boolean => /azeegle|govsec|government|chancell|gazette|azaniantimes|nationofazania|empireofazania|^(the)?azania$/.test(nameKey(name).replace(/\p{M}/gu, ''))

/** The desk and its like stand where a company of that name would. */
const TAKEN = new Set(['desk', 'new', 'act', 'mine', 'register', 'feed'])
export function slugOf(name: string): string {
  const slug = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)
  return !slug ? 'company' : TAKEN.has(slug) ? `${slug}-company` : slug
}

/** Whether a company would come to own itself, through however many others: `holds` gives whom each company belongs to. */
export function wouldCircle(owned: number, holder: number, holds: ReadonlyMap<number, readonly number[]>): boolean {
  const seen = new Set<number>()
  const next = [holder]
  while (next.length) {
    const id = next.pop()!
    if (id === owned) return true
    if (seen.has(id)) continue
    seen.add(id)
    next.push(...(holds.get(id) ?? []))
  }
  return false
}

/** A share as someone types it: whole per cent, or none said. `undefined` for what isn't one. */
export function readShare(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === '') return null
  const share = Number(value)
  return Number.isInteger(share) && share >= 1 && share <= 100 ? share : undefined
}

// ── What a place sells (Places → wares) ────────────────────────────────────

/**
 * Something sold at a place: "Bread", or "Moonlight by the jar". Most of it
 * is made up, for the roleplay; `chest` says a chest shop there sells it in
 * the game. There are no prices: nobody would keep them right.
 */
export type Ware = { item: string; chest: boolean }
export const WARES_MAX = 24
export const ITEM_MAX = 40

/** The wares as kept; null for what isn't a list of them. Empty rows are left out. */
export function readWares(value: unknown): Ware[] | null {
  if (value === null || value === undefined) return []
  if (!Array.isArray(value)) return null
  const wares: Ware[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object') return null
    const { item: named, chest } = row as { item?: unknown; chest?: unknown }
    const item = line(named)
    if (!item) continue
    if (item.length > ITEM_MAX) return null
    wares.push({ item, chest: chest === true })
  }
  return wares.length > WARES_MAX ? null : wares
}

/** The company as the map and lists show it. */
export type CompanyMark = { id: number; name: string; slug: string; awning: Awning; sign: Sign; trade: Trade }
