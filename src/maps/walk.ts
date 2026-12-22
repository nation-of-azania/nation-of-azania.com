import type { Point } from './geo'

/**
 * The walk that proves which player someone is, the parts the browser and
 * the server share: how near counts as there, how long there is, and what
 * the server answers (src/lib/walk.ts).
 */

/** This near a spot is on it, in blocks, whatever the height. */
export const WALK_NEAR = 4
/** How long the whole walk may take, and how long the proof then holds while the form is filled in. */
export const WALK_MS = 7 * 60_000
export const PROOF_MS = 20 * 60_000
/** How far off the spots are, in blocks: a walk nobody makes by chance, and no more than half a minute each. */
export const WALK_LEAST = 24
export const WALK_MOST = 44

export type WalkPurpose = 'join' | 'link' | 'reset'

export type Walk = {
  token: string
  player: string
  purpose: WalkPurpose
  /** The spot to walk to now; null once both are reached. */
  spot: Point | null
  /** How many of the two are reached. */
  reached: number
  /** When the walk, or once both are reached the proof, runs out: ms since the epoch. */
  until: number
}

export type WalkAnswer = { ok: true; walk: Walk } | { ok: false; message: string; /** Start again: this walk is over. */ over?: boolean }

export const onSpot = (at: { x: number; z: number }, spot: Point): boolean => Math.hypot(at.x - spot[0], at.z - spot[1]) <= WALK_NEAR
