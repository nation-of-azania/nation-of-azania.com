'use client'

import { useEffect, useMemo, useSyncExternalStore } from 'react'

import { nationFit, sameNation, type Abroad } from '@/maps/abroad'
import { anyLivesAmong } from '@/maps/cartography'
import type { MapRights, MapTown } from '@/maps/data'
import type { Bounds } from '@/maps/geo'

import type { RightsStatus } from './context'
import type { WorldState } from './world'

/**
 * Whose map this is. The pages are cached and the same for everyone, and
 * Azeegle Maps is for any player of the server, so who's looking is worked
 * out here, in the browser, from what it has already fetched: the account
 * (/session: the names its owner plays under) against the residents in the
 * world's reading (/maps/world.json). Nothing more is asked of the server.
 *
 * A visitor's map is the whole world's; a player's, their own nation's; an
 * Azanian's, Azania's, as it always was.
 */
export type Viewer =
  | { kind: 'visitor' }
  | { kind: 'azania' }
  /** A player of another nation, and where it is, for the map to open there. */
  | { kind: 'nation'; name: string; slug: string; fit: Bounds | null }

export type ViewerState = {
  viewer: Viewer
  /** Whether that's known. Until it is, it's what this browser last knew, else a visitor. */
  settled: boolean
}

export const VISITOR: Viewer = { kind: 'visitor' }
const AZANIA: Viewer = { kind: 'azania' }

/**
 * Who an account is to the map: staff, and whoever draws in or speaks for
 * Azania, first, wherever they play; then wherever their player lives; then,
 * naming no player at all, a member of the site is Azanian, and a guest
 * writer or a player who signed themselves up isn't. Null while the world that would say hasn't come.
 */
export function viewerOf(account: unknown, rights: MapRights, towns: MapTown[], home: string | null, world: Abroad | null): Viewer | null {
  if (!rights.user) return VISITOR
  if (rights.staff || rights.nation || rights.towns.length || rights.diplomacy) return AZANIA
  if (!rights.playsAs.length) return ['guest', 'player'].includes((account as { role?: string } | null)?.role ?? '') ? VISITOR : AZANIA
  if (towns.some((town) => anyLivesAmong(rights.playsAs, town.names))) return AZANIA
  if (!world) return null
  const town = world.reading.towns.find((candidate) => anyLivesAmong(rights.playsAs, candidate.people))
  if (!town?.nation) return VISITOR
  if (sameNation(town.nation, home)) return AZANIA
  const nation = world.nationByName.get(town.nation)
  return nation ? { kind: 'nation', name: nation.name, slug: nation.slug, fit: nationFit(nation) } : VISITOR
}

/** Where this browser keeps whose map it last was, so a player who comes back opens on their nation at once, with no flight there. */
const KEY = 'az-maps-home'

const isBounds = (value: unknown): value is Bounds =>
  Boolean(value) && (['minX', 'maxX', 'minZ', 'maxZ'] as const).every((side) => Number.isFinite((value as Bounds)[side]))

function readRemembered(): Viewer | null {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Viewer | null
    if (kept?.kind === 'azania') return AZANIA
    if (kept?.kind === 'nation' && typeof kept.name === 'string' && typeof kept.slug === 'string')
      return { kind: 'nation', name: kept.name, slug: kept.slug, fit: isBounds(kept.fit) ? kept.fit : null }
  } catch {
    // Storage out of reach, or not ours: nobody is remembered.
  }
  return null
}

function remember(viewer: Viewer): void {
  try {
    if (viewer.kind === 'visitor') window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, JSON.stringify(viewer))
  } catch {
    // Storage out of reach: the map opens on the world next time, and finds its way from there.
  }
}

// Read once a page load: what's remembered is about how the map opens, and mustn't change under it.
let remembered: Viewer | null | undefined
const once = (): Viewer | null => (remembered === undefined ? (remembered = readRemembered()) : remembered)
const never = () => () => {}

/** Whose map this browser last was; null on the server, for a visitor, and where storage is out of reach. */
export const useRemembered = (): Viewer | null => useSyncExternalStore(never, once, () => null)

export function useViewer({
  account,
  rights,
  rightsStatus,
  towns,
  home,
  world,
  worldStatus,
}: {
  account: unknown
  rights: MapRights
  rightsStatus: RightsStatus
  towns: MapTown[]
  home: string | null
  world: Abroad | null
  worldStatus: WorldState['status']
}): ViewerState {
  const kept = useRemembered()
  const known = useMemo(
    () => (rightsStatus === 'known' ? viewerOf(account, rights, towns, home, world) : null),
    [rightsStatus, account, rights, towns, home, world],
  )
  useEffect(() => {
    if (known) remember(known)
  }, [known])
  return useMemo(
    () => ({
      viewer: known ?? kept ?? VISITOR,
      // Neither the Registry nor the world answering, nothing better is coming.
      settled: known !== null || rightsStatus === 'unreachable' || worldStatus === 'down',
    }),
    [known, kept, rightsStatus, worldStatus],
  )
}

/** The Towny nation the viewer's map is about: theirs, Azania's for an Azanian, none for a visitor. */
export const nationOf = (viewer: Viewer, home: string | null): string | null =>
  viewer.kind === 'azania' ? home : viewer.kind === 'nation' ? viewer.name : null
