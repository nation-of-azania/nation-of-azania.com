'use client'

import L from 'leaflet'

import type { Point } from '@/maps/geo'
import { copyNearest, WORLD_WIDTH, worldCopyOf } from '@/maps/source'

/**
 * The copies of the world on the live map, for what stands at a spot in
 * one of them: the players' heads, the cards beside a mark or a spot, the
 * arrows on the map's border, and what the editor's tools draw. The map repeats the
 * world east and west, and every copy looks and answers the same, so a
 * thing at a spot stands in the copy the reader has it in, which a click
 * or the page decides.
 *
 * A copy is named by its world, counted from where the map opened: 0 the
 * one it opened in, +1 the next one east. The map re-bases itself as the
 * reader crosses a seam (./home.ts), and a copy counted from the real
 * world would then be another; counted from where the map opened it stays
 * the same, and so does everything standing in it.
 */

const worlds = new WeakMap<L.Map, number>()

/** The world the reader is in, which is the one drawn as the real world just now. */
export const worldOf = (map: L.Map): number => worlds.get(map) ?? 0

/** The map has been re-based: the reader is in `world` now (./home.ts, before anything is told to stand again). */
export const noteWorld = (map: L.Map, world: number): void => {
  worlds.set(map, world)
}

/** Where a spot of the real world lies on the map in one copy of it. */
export const latLngIn = (map: L.Map, [x, z]: Point, world: number): L.LatLng =>
  L.latLng(z, x + (world - worldOf(map)) * WORLD_WIDTH)

/** Which copy of the world a spot on the map lies in. */
export const worldAt = (map: L.Map, { lng }: L.LatLng): number => worldOf(map) + worldCopyOf(lng)

/** A spot on the map as one copy of the world has it: past the world's edge, if it lies in another. */
export const pointIn = (map: L.Map, { lng, lat }: L.LatLng, world: number): Point => [
  lng + (worldOf(map) - world) * WORLD_WIDTH,
  lat,
]

/** The copy in which a spot lies nearest to `near`, an x on the map as Leaflet has it: the middle of the page, unless told. */
export const worldNearest = (map: L.Map, [x]: Point, near = map.getCenter().lng): number =>
  worldOf(map) + copyNearest(x, near)

/**
 * The copy in which a card stands beside its spot: the one it stood in (or
 * was opened in: `held`) while the spot is on the page there; else the
 * real world, if it's on the page there; else whichever has it nearest.
 */
export function worldBeside(map: L.Map, spot: Point, held: number | null): number {
  const width = map.getSize().x
  const onPage = (world: number) => {
    const { x } = map.latLngToContainerPoint(latLngIn(map, spot, world))
    return x >= 0 && x <= width
  }
  if (held !== null && onPage(held)) return held
  const home = worldOf(map)
  return onPage(home) ? home : worldNearest(map, spot)
}
