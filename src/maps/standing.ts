import { livesAmong, playerNames, type CartographyAccount } from './cartography'

/**
 * What any player may do on Azeegle Maps by where they live, in any nation,
 * without anyone granting it (the ranks an admin grants are
 * src/maps/cartography.ts, and come first):
 *
 * - a resident adds places, roads and events inside their own town's
 *   claims, and changes or takes away what they added;
 * - the town's mayor, as the Rulercraft map names them, adds there too,
 *   changes what was added while they've been mayor, and may take away
 *   anything in the town. What was added under a mayor before them they
 *   can only take away: a town that changes hands keeps its record, and
 *   the staff can put it back;
 * - a place's owner, as the mayor confirmed them, writes its name, its
 *   description and its hours, for as long as they live in the town. The
 *   mayor may also name someone from outside it, of any nation or none (an
 *   embassy's ambassador): theirs until the mayor says otherwise, wherever
 *   they live;
 * - or the owner is a company (src/business/rules.ts), by the mayor's word
 *   too. Whoever keeps the company writes the same of the place, wherever
 *   they live, and a company handed on takes its places along.
 *
 * Nothing taken away is gone at once (see TRASH_DAYS). Pure, for the server
 * (src/access/standing.ts) and the map in the browser alike. Tested by
 * `pnpm test:standing`.
 */

/** How long what's taken away can be put back. What a mayor took away that others had added is kept for good. */
export const TRASH_DAYS = 30

/** The most someone without a rank may add, and change, in a day. */
export const DAILY_ADDS = 30
export const DAILY_CHANGES = 150

/** The most places someone may be waiting to have confirmed as theirs. */
export const CLAIMS_WAITING = 5

/** A town as the Rulercraft map has it: who rules it, who lives there. */
export type TownPeople = { ruler: string | null; people: readonly string[] }

/** Something on the map, as these rules look at it. `mine`: the asker added it. */
export type Entry = {
  mine: boolean
  /** The mayor the town had when it was added; null when that isn't known. */
  madeUnder: string | null
  /** The player whose place it is; null for none, and for roads and events. */
  owner: string | null
  /** The mayor named an owner who lives elsewhere. */
  ownerOutside: boolean
  /** The place's owner is a company in the register, and the asker keeps it. */
  keepsOwner: boolean
}

type PlayerAccount = (CartographyAccount & { mapBarred?: boolean | null; photographer?: boolean | null }) | null

/** The names someone may act under on the map; none when an admin has kept them from it. */
export const actingNames = (account: PlayerAccount): string[] => (account?.mapBarred ? [] : playerNames(account))

export const isOneOf = (name: string | null | undefined, names: readonly string[]): boolean => livesAmong(name, names)

export const rulesIn = (names: readonly string[], town: TownPeople | null): boolean => Boolean(town && isOneOf(town.ruler, names))
export const livesIn = (names: readonly string[], town: TownPeople | null): boolean =>
  Boolean(town && (rulesIn(names, town) || names.some((name) => livesAmong(name, town.people))))

/** Whether they may add something in this town. */
export const mayAddIn = livesIn

/** How much of an entry in this town they may change: all of it, its words alone, or nothing. */
export function changeLevel(names: readonly string[], town: TownPeople | null, entry: Entry): 'all' | 'words' | null {
  if (!town) return null
  const lives = livesIn(names, town)
  if (lives && (entry.mine || (rulesIn(names, town) && isOneOf(entry.madeUnder, names)))) return 'all'
  return entry.keepsOwner || (isOneOf(entry.owner, names) && (lives || entry.ownerOutside)) ? 'words' : null
}

/** Whether they may take it away: what they added, wherever they live now, and anything in a town they rule. */
export const mayTakeAway = (names: readonly string[], town: TownPeople | null, entry: Entry): boolean =>
  names.length > 0 && (entry.mine || rulesIn(names, town))

/** The longest a town's description may be. */
export const ABOUT_MAX = 600

/**
 * Whether they may write a town's description: its mayor by the Rulercraft
 * map, in any nation, and staff; in Azania's towns (`id`, null abroad) also
 * whom an admin made their mayor here, and abroad the world rank.
 */
export const mayWriteAbout = (
  writer: { staff: boolean; anywhere: boolean; mayorOf: readonly number[]; actsAs: readonly string[] },
  town: { id: number | null; ruler: string | null },
): boolean => writer.staff || isOneOf(town.ruler, writer.actsAs) || (town.id === null ? writer.anywhere : writer.mayorOf.includes(town.id))

/**
 * Whether someone's photos may go on the map. A picture can't be judged by a
 * rule, so an account that signed itself up needs an admin's word first
 * (Users → Azeegle Maps → May add photos); a rank, a mayorship or an account
 * an admin made has it already.
 */
export function mayAddPhotos(account: PlayerAccount): boolean {
  if (!account) return false
  if (account.role === 'admin' || account.role === 'editor') return true
  if (account.mapBarred) return false
  return account.role !== 'player' || Boolean(account.photographer) || (Boolean(account.cartography) && account.cartography !== 'none') || Boolean(account.mayorOf?.length)
}

/**
 * How a place's owner stands: `owner` while they live in its town, or
 * wherever they live when the mayor named them from outside it; `former`
 * once they've left, or once the town is gone. `unknown` when the
 * town's residents aren't known just now, and then it's shown as it was.
 */
export function ownerStanding(owner: string | null, town: TownPeople | null | undefined, outside: boolean): 'none' | 'owner' | 'former' | 'unknown' {
  if (!owner) return 'none'
  if (town === undefined) return 'unknown'
  return town && (outside || livesIn([owner], town)) ? 'owner' : 'former'
}

/** A name as someone plays under it: Java's, or Bedrock's behind its dot. */
export const isPlayerName = (name: string): boolean => /^(\.[A-Za-z0-9_]{1,16}|[A-Za-z0-9_]{2,16})$/.test(name)
