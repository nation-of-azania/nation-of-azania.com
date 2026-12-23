import { blocksBetween, sameNation } from './abroad'
import type { Point } from './geo'
import { isServerKind } from './trading'
import { CAPITAL_WAR_RADIUS, type World, type WorldTown } from './world'

/**
 * Nation reach, for whoever is looking: the server lets a nation besiege
 * the towns within CAPITAL_WAR_RADIUS blocks of its capital, so which
 * nations reach a town, and which towns a nation reaches, can be told from
 * the world's reading alone, for any nation alike. The pages are the same
 * for everyone, so the panels ask this in the browser
 * (src/components/maps/panels/reach.tsx). A nation with no capital on the
 * map reaches nowhere that can be told, and a town with no home block is
 * in nobody's reckoning: neither is ever guessed at.
 */

/** A nation as its reach is measured: its capital, and where that stands. */
export type Seat = { nation: string; colour: string | null; town: string; home: Point }

/** Whether a distance from a capital is within its nation's reach, by the server's rule: the wall itself counts. */
export const isWithin = (blocks: number): boolean => blocks <= CAPITAL_WAR_RADIUS

/** Every nation with a capital on the map. */
export const seatsOf = (world: Pick<World, 'nations'>): Seat[] =>
  world.nations.flatMap(({ name, colour, capital }) => (capital ? [{ nation: name, colour, town: capital.town, home: capital.home }] : []))

/** A nation's capital; null when it has none on the map, or isn't there. */
export const seatOf = (world: Pick<World, 'nations'>, nation: string | null): Seat | null =>
  seatsOf(world).find((seat) => sameNation(seat.nation, nation)) ?? null

/** The nations whose capitals have a spot within reach, nearest first, but for its own (`own`), which doesn't besiege itself. */
export const reachedFrom = (world: Pick<World, 'nations'>, at: Point, own: string | null): Seat[] =>
  seatsOf(world)
    .filter((seat) => !sameNation(seat.nation, own))
    .map((seat) => ({ seat, blocks: blocksBetween(seat.home, at) }))
    .filter(({ blocks }) => isWithin(blocks))
    .sort((a, b) => a.blocks - b.blocks || a.seat.nation.localeCompare(b.seat.nation))
    .map(({ seat }) => seat)

/** Those of some towns a capital reaches. */
export const withinReach = <T extends { home: Point | null }>(seat: Pick<Seat, 'home'>, towns: T[]): T[] =>
  towns.filter((town) => town.home && isWithin(blocksBetween(seat.home, town.home)))

/** What lies within a nation's reach that isn't its own: other nations' towns and sites, of how many nations, and what belongs to none. The server's own places can't be besieged. */
export function reachOver(world: Pick<World, 'towns'>, seat: Seat) {
  const reached: Pick<WorldTown, 'kind' | 'nation'>[] = withinReach(
    seat,
    world.towns.filter((town) => !isServerKind(town.kind) && !sameNation(town.nation, seat.nation)),
  )
  const held = reached.filter((town) => town.nation)
  const towns = held.filter((town) => town.kind === 'town').length
  return {
    towns,
    sites: held.length - towns,
    nations: new Set(held.map((town) => town.nation)).size,
    /** Of no nation: towns alone, since a site nobody holds is said on its own page. */
    free: reached.filter((town) => !town.nation && town.kind === 'town').length,
  }
}

/** The nations whose capitals reach any of a nation's towns, with how many of them; those that reach the most first. */
export const reachOnto = (world: Pick<World, 'nations'>, nation: string, towns: { home: Point | null }[]): { seat: Seat; reached: number }[] =>
  seatsOf(world)
    .filter((seat) => !sameNation(seat.nation, nation))
    .map((seat) => ({ seat, reached: withinReach(seat, towns).length }))
    .filter(({ reached }) => reached > 0)
    .sort((a, b) => b.reached - a.reached || a.seat.nation.localeCompare(b.seat.nation))
