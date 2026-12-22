import { sameNation } from './abroad'
import { spoken, type MapTown } from './data'
import type { Outline, Point } from './geo'
import type { Siege } from './world'

/**
 * Sieges as Azania Maps says them (src/maps/world.ts → Siege, from
 * SiegeWar's marker): who Azania is in one, and its figures in plain
 * words — sessions fought, who's ahead, who holds the banner, the battle's
 * points and time — for the card on the map, the panels and the front.
 * Pure functions, so every place says a siege the same way.
 */

/** Azania's side in a siege: its town besieged or itself the defender, itself the attacker, or neither. */
export type SiegeSide = 'defending' | 'attacking' | null

/** What a siege is measured against: Azania's Towny nation and its towns. */
export type HomeSide = { nation: string | null; towns: Pick<MapTown, 'name' | 'townyId'>[] }

/** A side's name as SiegeWar gives it (a nation, or a town of none) is Azania's. */
const isOurs = (name: string | null, home: HomeSide): boolean =>
  Boolean(name) &&
  (sameNation(name, home.nation) || home.towns.some((town) => town.name.toLowerCase() === name!.toLowerCase()))

export function azaniaSide(siege: Siege, home: HomeSide): SiegeSide {
  const ourTown = home.towns.some((town) => town.townyId && town.townyId === siege.townId)
  if (ourTown || isOurs(siege.defender, home) || sameNation(siege.townNation, home.nation)) return 'defending'
  if (isOurs(siege.attacker, home)) return 'attacking'
  return null
}

/** A siege as the maps draw it: the siege, Azania's side in it, and its town's claims and home when known. */
export type SiegeOnMap = { siege: Siege; side: SiegeSide; town: { claims: Outline[]; home: Point | null } | null }

/** "Cape Agulhas", or "a town" when SiegeWar didn't say. */
const townWords = (siege: Siege) => (siege.town ? spoken(siege.town) : 'a town')

/** The siege in a line, as the front and the alert say it; `us`, whose side `side` is: Azania's, unless the map is another nation's player's. */
export function siegeHeadline(siege: Siege, side: SiegeSide, us = 'Azania'): string {
  if (side === 'defending') return `${townWords(siege)} is under siege`
  if (side === 'attacking') return `${us} is besieging ${townWords(siege)}`
  return `${spoken(siege.attacker)} is besieging ${townWords(siege)}`
}

/** "Siege: The Balkan Kingdom vs Azania", as SiegeWar titles it, spoken. */
export const siegeTitle = (siege: Siege): string => `Siege: ${spoken(siege.attacker)} vs ${spoken(siege.defender)}`

/** What kind of siege it is, in a sentence; null for one SiegeWar didn't type. */
export function siegeKind(siege: Siege): string | null {
  const attacker = spoken(siege.attacker)
  const defender = spoken(siege.defender)
  switch (siege.type?.trim().toLowerCase()) {
    case 'conquest':
      return `A conquest: ${attacker} means to take ${townWords(siege)}.`
    case 'revolt':
      return `A revolt: ${townWords(siege)} is rising against ${defender}.`
    case 'suppression':
      return `A suppression: ${attacker} is putting down ${townWords(siege)}’s revolt.`
    case 'liberation':
      return `A liberation: ${attacker} means to free ${townWords(siege)} from its occupier.`
    default:
      return siege.type ? `${siege.type}.` : null
  }
}

/** Who holds the banner, and how many of them stand at it: "Attackers (3)" from SiegeWar. */
export function bannerWords(siege: Siege): string | null {
  const raw = siege.bannerControl?.trim()
  if (!raw) return null
  const match = /^(attackers|defenders|nobody)\b(?:\s*\((\d+)\))?/i.exec(raw)
  if (!match) return raw
  const side = match[1].toLowerCase()
  if (side === 'nobody') return 'Nobody holds the banner'
  const who = side === 'attackers' ? spoken(siege.attacker) : spoken(siege.defender)
  const count = match[2] ? Number(match[2]) : null
  return `${who} holds the banner${count ? `, ${count} at it` : ''}`
}

/** Who's ahead by the siege balance (positive favours the attacker), and by how much. */
export function balanceWords(siege: Siege): string | null {
  if (siege.balance == null) return null
  if (siege.balance === 0) return 'Even'
  const ahead = siege.balance > 0 ? siege.attacker : siege.defender
  return `${spoken(ahead)} ahead by ${Math.abs(siege.balance).toLocaleString('en-GB')}`
}

/** Short words a name's initials skip: "The Balkan Kingdom" is BK. */
const SLIGHT = new Set(['the', 'of', 'and', 'de', 'del', 'la', 'le', 'du', 'von', 'van'])

/** A name's own words, the slight ones left out unless that leaves none. */
function wordsOf(name: string): string[] {
  const words = name.split(/\s+/).filter(Boolean)
  const strong = words.filter((word) => !SLIGHT.has(word.toLowerCase()))
  return strong.length ? strong : words
}

/** Both sides' names together fit the ends of a balance bar as they are. */
const FIT_TOGETHER = 20

/**
 * The two sides' names for the ends of a balance bar, attacker then
 * defender: as they are when both fit, else as initials ("Imperial
 * Avalonia" is IA; a name of one word stays that word). Two names with
 * the same initials go by their first words instead, and two that still
 * read alike by their parts in the siege.
 */
export function sideTags(siege: Siege): [attacker: string, defender: string] {
  const attacker = spoken(siege.attacker)
  const defender = spoken(siege.defender)
  if (attacker.length + defender.length <= FIT_TOGETHER) return [attacker, defender]
  const tag = (name: string) => {
    const words = wordsOf(name)
    return words.length === 1 ? words[0] : words.map((word) => word[0].toUpperCase()).join('')
  }
  const alike = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const tags: [string, string] = [tag(attacker), tag(defender)]
  if (!alike(...tags)) return tags
  const first: [string, string] = [wordsOf(attacker)[0], wordsOf(defender)[0]]
  return alike(...first) ? ['Attacker', 'Defender'] : first
}

/** "2 of 7 battle sessions fought". */
export const progressWords = (siege: Siege): string | null =>
  siege.progress
    ? `${siege.progress.done} of ${siege.progress.of} battle session${siege.progress.of === 1 ? '' : 's'} fought`
    : null

/** A battle's points, a side each, as numbers ("+260" is 260). */
export function pointsOf(siege: Siege): { attacker: number; defender: number } | null {
  if (!siege.battlePoints) return null
  // SiegeWar writes the attackers' points with a plus and the defenders' with a minus ("+730 / -1530"), each side's
  // sign the way it moves the balance; both are points earned (seen in a battle, 1 November 2026).
  const read = (value: string) => Math.abs(Number.parseInt(value.replace(/[^\d-]/g, ''), 10))
  const attacker = read(siege.battlePoints.attacker)
  const defender = read(siege.battlePoints.defender)
  return Number.isFinite(attacker) && Number.isFinite(defender) ? { attacker, defender } : null
}

/** How long this battle has left, or that none is on: a quiet siege burns, a battle has its clock. */
export function timeWords(siege: Siege): string {
  if (!siege.battle) return 'Quiet: no battle on just now'
  const left = siege.battleTimeLeft?.trim()
  return left ? `${left} left in this battle` : 'A battle is on'
}

/** "$2,500 in the war chest", as SiegeWar formats the sum. */
export const chestWords = (siege: Siege): string | null =>
  siege.warChest ? `${siege.warChest.replace(/\.00$/, '')} in the war chest` : null

/** Sieges in the order they matter here: Azania's own first (defending, then attacking), battles before quiet ones. */
export function bySiegeWeight<T extends { siege: Siege; side: SiegeSide }>(entries: T[]): T[] {
  const rank = (side: SiegeSide) => (side === 'defending' ? 0 : side === 'attacking' ? 1 : 2)
  return [...entries].sort(
    (a, b) => rank(a.side) - rank(b.side) || Number(b.siege.battle) - Number(a.siege.battle),
  )
}
