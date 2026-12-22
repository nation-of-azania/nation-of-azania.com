import type { PayloadRequest } from 'payload'

import { worldReading } from '../lib/snapshot'
import { inOutlines, type Outline, type Point } from '../maps/geo'
import { livesIn, type TownPeople } from '../maps/standing'

/**
 * The world's towns as the server reads them for one request: who lives
 * where, and whose claims hold a point (src/maps/standing.ts has the
 * rules). From the same shared reading of the marker file as the world's
 * routes (src/lib/world.ts), or as last saved while the map is down. Read
 * only when a change needs it, and never when Payload works out what an
 * account may do (on every signed-in visit).
 */

export type StandingTown = TownPeople & { key: string; name: string; nation: string | null; claims: Outline[] }

const WORLD_KEY = 'azeegleTowns'

/** Every players' town on the map; null when neither the map nor a saved reading answers. */
export async function worldTowns(req: Pick<PayloadRequest, 'context'>): Promise<StandingTown[] | null> {
  const cached = req.context[WORLD_KEY] as Promise<StandingTown[] | null> | undefined
  if (cached) return cached
  const promise = worldReading().then((reading) =>
    reading
      ? reading.value.towns.flatMap(({ id, name, nation, kind, ruler, people, claims }): StandingTown[] =>
          kind === 'town' && id ? [{ key: id, name, nation, ruler, people, claims }] : [],
        )
      : null,
  )
  req.context[WORLD_KEY] = promise
  return promise
}

/** The town whose claims hold every one of the points; null for none. */
export const holding = (towns: StandingTown[], points: Point[]): StandingTown | null =>
  points.length ? (towns.find((town) => points.every((point) => inOutlines(point, town.claims))) ?? null) : null

/** The towns any of these names lives in or rules. */
export const homesOf = (towns: StandingTown[], names: readonly string[]): StandingTown[] => towns.filter((town) => livesIn(names, town))
