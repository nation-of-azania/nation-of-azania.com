import { nationKey, worldSlug } from './abroad'
import { anyLivesAmong, type Cartography } from './cartography'
import { abroadHref, nationHref } from './url'
import type { WorldTown } from './world'

/**
 * Photos on Azania Maps (a place's, a town's, the nation's, and those of
 * towns and nations abroad), the parts that need no browser: the size a
 * photo is scaled down to before it's sent, the name it's sent under, where
 * a photo lies in the frame it's shown whole in, whose photos they are and
 * how those abroad are kept, who may set those abroad, and what of the
 * nation's settings someone other than an admin may set. `pnpm test:photos`.
 */

/** A photo's long side as sent, in pixels: the largest copy the site keeps of any image (Media → `hero`). */
export const PHOTO_LONG_SIDE = 1920

/** JPEG qualities tried in turn: the first that fits `PHOTO_SEND_BYTES` is sent. */
export const PHOTO_QUALITIES = [0.85, 0.75, 0.6] as const

/** The most a photo may weigh as sent: under the server's 4 MB, and a function's 4.5 MB a request. */
export const PHOTO_SEND_BYTES = 3.5 * 1024 * 1024

/** The longest a photo's description may be. */
export const PHOTO_ALT_MAX = 160

/**
 * The size a picture is drawn at so that its long side is `max` at most,
 * its shape kept. Never larger than it came: a small picture stays as it is.
 */
export function fitWithin(width: number, height: number, max = PHOTO_LONG_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * The name a photo is sent under: the file's own, tidied, as a JPEG (which
 * is what the browser makes of it). A phone's "IMG_2041.HEIC" becomes
 * "img-2041.jpg"; a name with nothing left in it becomes "photo.jpg".
 */
export function photoFilename(name: string): string {
  const stem = name
    .replace(/\.[^./\\]+$/, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  return `${stem || 'photo'}.jpg`
}

/** "412 KB", "6.2 MB": a file's weight, as the editor says it. */
export function bytesWords(bytes: number): string {
  if (bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  const mb = bytes / (1024 * 1024)
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`
}

/**
 * Where a picture lies in a frame it's shown whole in, centred
 * (`object-fit: contain`): the frame's own measure, so a press beside the
 * picture can be told from one on it.
 */
export function containRect(
  frame: { width: number; height: number },
  picture: { width: number; height: number },
): { left: number; top: number; width: number; height: number } {
  if (!(picture.width > 0) || !(picture.height > 0) || !(frame.width > 0) || !(frame.height > 0)) {
    return { left: 0, top: 0, width: frame.width, height: frame.height }
  }
  const scale = Math.min(frame.width / picture.width, frame.height / picture.height)
  const width = picture.width * scale
  const height = picture.height * scale
  return { left: (frame.width - width) / 2, top: (frame.height - height) / 2, width, height }
}

/**
 * Whose photos: one of Azania's towns (a held site's too), by its id;
 * Azania's own, at the head of the map's front; or, abroad, a town (or a
 * site another nation holds) by its Towny id, which survives renames, and
 * another nation by its name, the one thing it's known by. Those abroad
 * carry their page's address too (`slug`), to regenerate after a change.
 */
export type PhotoOwner =
  | { kind: 'town'; id: number }
  | { kind: 'nation' }
  | { kind: 'abroad-town'; id: string; slug: string }
  | { kind: 'abroad-nation'; name: string; slug: string }

/** A town or a nation abroad, as whose photos they are. */
export type AbroadOwner = Extract<PhotoOwner, { kind: 'abroad-town' | 'abroad-nation' }>

export const isAbroadOwner = (owner: PhotoOwner): owner is AbroadOwner =>
  owner.kind === 'abroad-town' || owner.kind === 'abroad-nation'

/** An owner as a key: "town:12", "nation", "abroad-town:<Towny id>", "abroad-nation:the balkan kingdom". */
export function ownerKey(owner: PhotoOwner): string {
  switch (owner.kind) {
    case 'town':
      return `town:${owner.id}`
    case 'nation':
      return 'nation'
    default: {
      const row = abroadPhotoRow(owner)
      return `abroad-${row.kind}:${row.key}`
    }
  }
}

/*
 * Towns and nations abroad aren't in the database: their photos are kept
 * on their own, one row per town or nation that has any (Abroad photos,
 * src/collections/maps/AbroadPhotos.ts), by its kind and a key: a town's
 * Towny id, a nation's name as the map spells it, matched in any case and
 * with spaces or underscores alike, as Azania's diplomacy matches nations.
 */

export const ABROAD_PHOTO_KINDS = ['town', 'nation'] as const
export type AbroadPhotoKind = (typeof ABROAD_PHOTO_KINDS)[number]

/** A town or a nation abroad as its photos are kept. */
export type AbroadPhotoRow = { kind: AbroadPhotoKind; key: string }

export const isAbroadPhotoKind = (value: unknown): value is AbroadPhotoKind =>
  ABROAD_PHOTO_KINDS.includes(value as AbroadPhotoKind)

/** A key as kept: a town's Towny id, trimmed; a nation's name as nationKey says it ("The_Balkan_Kingdom" → "the balkan kingdom"). */
export const abroadPhotoKey = (kind: AbroadPhotoKind, key: string): string =>
  kind === 'town' ? key.trim() : nationKey(key)

/** The row an owner abroad is kept under. */
export const abroadPhotoRow = (owner: AbroadOwner): AbroadPhotoRow =>
  owner.kind === 'abroad-town'
    ? { kind: 'town', key: abroadPhotoKey('town', owner.id) }
    : { kind: 'nation', key: abroadPhotoKey('nation', owner.name) }

/** A row read back, as kept; null for one that names no town or nation. */
export function abroadRowOf(doc: { kind?: unknown; key?: unknown } | null | undefined): AbroadPhotoRow | null {
  if (!doc || !isAbroadPhotoKind(doc.kind) || typeof doc.key !== 'string') return null
  const key = abroadPhotoKey(doc.kind, doc.key)
  return key ? { kind: doc.kind, key } : null
}

/**
 * Where someone lives abroad, by the world's reading: the towns abroad
 * whose residents include any of the names they play under (cartography.ts
 * → playerNames), by Towny id, and the nations of those towns, both as kept. Azania's own towns are left out
 * by whoever reads it (they're no town abroad), and a site has no residents.
 */
export type AbroadStanding = { towns: string[]; nations: string[] }

export const NO_STANDING: AbroadStanding = { towns: [], nations: [] }

export function standingAbroad(
  names: readonly string[],
  towns: readonly Pick<WorldTown, 'id' | 'nation' | 'people'>[],
): AbroadStanding {
  if (names.length === 0) return NO_STANDING
  const homes = towns.filter((town) => town.id && anyLivesAmong(names, town.people))
  if (homes.length === 0) return NO_STANDING
  return {
    towns: homes.map((town) => abroadPhotoKey('town', town.id!)),
    nations: [...new Set(homes.flatMap((town) => (town.nation ? [abroadPhotoKey('nation', town.nation)] : [])))],
  }
}

/**
 * Whether someone may set the photos of a town or a nation abroad: staff
 * and the world rank (staff are `world`) any; anyone else, whatever their
 * rank, the town they live in and its nation. Said once, for the server
 * (src/access/abroad.ts) and the map in the browser alike.
 */
export const mayPictureAbroad = (rank: Cartography, standing: AbroadStanding, row: AbroadPhotoRow): boolean =>
  rank === 'world' || (row.kind === 'town' ? standing.towns : standing.nations).includes(abroadPhotoKey(row.kind, row.key))

/** An address of the world's pages, as worldSlug makes them. */
const WORLD_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * An owner abroad as the map names it after setting its photos, with the
 * page to regenerate (src/app/(frontend)/maps/revalidate/route.ts); null
 * for anything else, since anyone may send anything. A nation's page is
 * its name's. A town's address is the world's to give (two towns of one
 * name are told apart there), so it's taken as sent, in the form one has.
 */
export function abroadPageOf(value: unknown): { owner: AbroadOwner; path: string } | null {
  if (!value || typeof value !== 'object') return null
  const { kind, id, name, slug } = value as Record<string, unknown>
  if (typeof slug !== 'string' || slug.length > 120 || !WORLD_SLUG.test(slug)) return null
  if (kind === 'abroad-town' && typeof id === 'string' && id.trim() && id.length <= 120) {
    return { owner: { kind, id: id.trim(), slug }, path: abroadHref(slug) }
  }
  if (kind === 'abroad-nation' && typeof name === 'string' && name.length <= 120 && worldSlug(name) === slug) {
    return { owner: { kind, name, slug }, path: nationHref(slug) }
  }
  return null
}

/** Whether they may set any photos abroad at all, and so send them: staff, the world rank, and anyone living in a town abroad. */
export const mayPictureAnyAbroad = (rank: Cartography, standing: AbroadStanding): boolean =>
  rank === 'world' || standing.towns.length > 0

/**
 * What a change to the nation's settings (Settings → Azania Maps) sets
 * besides its photos, field by field. Staff and cartographers of the
 * nation rank may set the photos from the map; anything more is the
 * admins' (src/globals/AzaniaMaps.ts).
 */
export const beyondPhotos = (data: unknown): string[] =>
  data && typeof data === 'object'
    ? Object.entries(data)
        .filter(([key, value]) => key !== 'photos' && value !== undefined)
        .map(([key]) => key)
    : []

/** A list with the item at `from` moved to `to`; the list itself when there's nothing to move. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}
