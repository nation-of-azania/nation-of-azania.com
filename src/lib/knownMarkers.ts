import type { Point } from '../maps/geo'
import type { MarkerFile } from './dynmap'
import known from './known-markers.json'

/**
 * The Rulercraft map's markers as it last had them all, for when it loses
 * them. In late December 2026 the server's Dynmap dropped every marker with
 * an icon of Rulercraft's own: towns' homes, and with them which town is a
 * capital, outposts' spawns, and the server's trading posts. The claims and
 * the towns' facts stayed. They were back by the 31st. While they're gone,
 * a town's are taken from here (townsOf in ./dynmap.ts), as long as they
 * still lie on its land.
 *
 * Written by `pnpm keep:markers`, by hand, from a file that has them all:
 * by Towny's id, so a renamed town keeps its own.
 */

export type KnownTown = {
  home: [x: number, y: number, z: number]
  /** The nation it was the capital of. */
  capitalOf?: string
  outposts?: { at: Point; name: string | null }[]
}
export type KnownPlace = { id: string; label: string; icon: string; at: Point }
export type KnownMarkers = { at: string; towns: Record<string, KnownTown>; places: KnownPlace[] }

const { towns, places } = known as unknown as KnownMarkers

export const knownTown = (id: string | null): KnownTown | null => (id && Object.hasOwn(towns, id) ? towns[id] : null)
export const KNOWN_PLACES: readonly KnownPlace[] = places

/** Too few areas to tell from: a file in a test, not the world. */
const ENOUGH_AREAS = 20

/** Whether a file has lost its towns' markers. Every town has a home on a sound map; one that says so for hardly any doesn't know. */
export function markersLost(file: MarkerFile): boolean {
  const set = file.sets?.['towny.markerset']
  const names = new Set(Object.values(set?.areas ?? {}).map((area) => area.label?.trim().toLowerCase()))
  if (names.size < ENOUGH_AREAS) return false
  const homes = Object.keys(set?.markers ?? {}).filter((id) => id.endsWith('__home')).length
  return homes < names.size / 2
}
