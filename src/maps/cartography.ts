/**
 * How far someone may draw on Azania Maps (places, roads, events), as an
 * admin sets it on their account (Users → Azania Maps → Cartography). Four
 * ranks, each taking in the one before:
 *
 * - `none`: no drawing; looking only.
 * - `town`: inside their own towns' claims: the towns they are mayor of, and
 *   the towns they live in, under their Minecraft name or their Bedrock one
 *   (as the Rulercraft map lists the residents).
 * - `nation`: inside any of Azania's towns' claims.
 * - `world`: anywhere: between Azania's towns (national roads), abroad, and
 *   outside every town's bounds.
 *
 * A mayor always draws in the towns they are mayor of, whatever their rank;
 * staff (editors, admins) draw anywhere. Pure, for the server's checks
 * (src/access/maps.ts) and the map's own (src/maps/data.ts → mapRightsOf).
 */

export const CARTOGRAPHY = ['none', 'town', 'nation', 'world'] as const
export type Cartography = (typeof CARTOGRAPHY)[number]

export const CARTOGRAPHY_LABELS: Record<Cartography, string> = {
  none: 'None',
  town: 'Their own towns',
  nation: 'All of Azania’s towns',
  world: 'International and outside bounds',
}

export type CartographyAccount = {
  role?: string | null
  cartography?: string | null
  minecraftName?: string | null
  bedrockName?: string | null
  mayorOf?: (number | { id: number })[] | null
} | null

/** A town as the rights are read from it: its id, and its residents' Minecraft names. */
export type ResidentTown = { id: number; residents: string[] }

const isCartography = (value: unknown): value is Cartography => CARTOGRAPHY.includes(value as Cartography)

/** Editors and admins. */
export const isStaff = (account: CartographyAccount): boolean => account?.role === 'editor' || account?.role === 'admin'

/** Someone's rank: staff draw anywhere; else as set, none when unset. */
export function cartographyOf(account: CartographyAccount): Cartography {
  if (!account) return 'none'
  if (isStaff(account)) return 'world'
  return isCartography(account.cartography) ? account.cartography : 'none'
}

const idOf = (value: number | { id: number }): number | null => (typeof value === 'number' ? value : (value?.id ?? null))

/** The towns someone is mayor of. */
export const mayorTowns = (account: CartographyAccount): number[] =>
  (account?.mayorOf ?? []).map(idOf).filter((id): id is number => typeof id === 'number')

/**
 * Whether a Minecraft name is among a town's residents as the map lists
 * them: in any case, spaces about either ignored. No name lives anywhere.
 */
export function livesAmong(name: string | null | undefined, residents: readonly string[]): boolean {
  const wanted = name?.trim().toLowerCase()
  return Boolean(wanted) && residents.some((resident) => resident.trim().toLowerCase() === wanted)
}

/**
 * The names someone plays under, as their account has them: their Java one
 * and their Bedrock one (with its dot), either, both or neither. To
 * Rulercraft they are two players, each with a town of its own.
 */
export function playerNames(account: CartographyAccount): string[] {
  const names = [account?.minecraftName, account?.bedrockName].map((name) => name?.trim() ?? '').filter(Boolean)
  return [...new Set(names)]
}

/** Whether any of someone's names is among a town's residents. */
export const anyLivesAmong = (names: readonly string[], residents: readonly string[]): boolean =>
  names.some((name) => livesAmong(name, residents))

/** The towns someone lives in under any of their names, by the residents the map lists (any case). */
export function residentTowns(account: CartographyAccount, towns: ResidentTown[]): number[] {
  const names = playerNames(account)
  return towns.filter((town) => anyLivesAmong(names, town.residents)).map((town) => town.id)
}

/**
 * The towns someone may draw in by their own standing: their mayorships
 * always, and from the `town` rank up the towns they live in.
 */
export function ownTowns(account: CartographyAccount, towns: ResidentTown[]): number[] {
  const own = new Set(mayorTowns(account))
  if (cartographyOf(account) !== 'none') for (const id of residentTowns(account, towns)) own.add(id)
  return [...own]
}

/** Whether a rank with these own towns may draw or edit what lies in `town` (null: in no town of Azania's). */
export function mayDrawIn(rank: Cartography, own: number[], town: number | null): boolean {
  if (rank === 'world') return true
  if (town == null) return false
  return rank === 'nation' || own.includes(town)
}

/** Whether they may draw at all. */
export const mayDraw = (rank: Cartography, own: number[]): boolean => rank === 'world' || rank === 'nation' || own.length > 0

/*
 * A town's own page has two things written for it rather than read from
 * Towny. Its photos are for whoever may draw in it (mayDrawIn): its mayors
 * and residents of the town rank, the nation rank and up, and staff. Its
 * description is its mayors' own, and staff's.
 */

/** Whether they may write a town's description: its mayors, and staff. */
export const mayDescribe = (staff: boolean, mayorOf: number[], town: number): boolean => staff || mayorOf.includes(town)

/** Whether a rank may set the photos of Azania itself, at the head of the map's front: the nation rank and up (staff are `world`). */
export const mayPictureNation = (rank: Cartography): boolean => rank === 'nation' || rank === 'world'

/*
 * Towns and nations abroad have photos too, and no drawing in them: staff
 * and the world rank set any town's or nation's, and anyone else, whatever
 * their rank, those of the town abroad they live in and of its nation
 * (src/maps/photos.ts → mayPictureAbroad, by anyLivesAmong above).
 */
