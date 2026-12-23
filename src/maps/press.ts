/**
 * What a press on the map catches, of all that's marked and named there.
 * A pin is a couple of dozen pixels across and a town's dot half a dozen,
 * so each is given room round it, more under a finger than a pointer; and
 * where two have room at the same spot the nearer has the press, not the
 * one drawn last. Pure: layers/PressLayer.tsx draws the room each has and
 * asks here.
 */

/** Something to press: its mark, its name, or both, and what a press on either opens. */
export type PressTarget<T> = {
  pick: T
  /** The mark: its middle, and how far it's drawn from it, in px. */
  mark?: { x: number; y: number; r: number } | null
  /** The name's box, where it's drawn. */
  name?: PressBox | null
  /** A nation's name spans its land and is given no room beyond its own letters' box. */
  exact?: boolean
}

export type PressBox = { x: number; y: number; width: number; height: number }

/** The room given, in px: from a mark's middle at the least, and round a name. 44 across is what a finger needs. */
export type PressRoom = { mark: number; name: number }
export const PRESS_ROOM: { mouse: PressRoom; touch: PressRoom } = {
  mouse: { mark: 16, name: 5 },
  touch: { mark: 22, name: 9 },
}
/** Over a nation's land far out, where the land opens too: a mark must be all but pressed, or the sixty trading outposts would have the smaller nations between them. */
export const CLOSE_ROOM: PressRoom = { mark: 10, name: 2 }

/** Beyond a mark drawn larger than its room (a siege in its ring, a pin chosen), a little still. */
const BEYOND = 4
/** A press this near the middle of a mark is on it, however small it's drawn: a dot under a nation's name can still be had. */
const ON = 6

/** How far from its middle a mark takes a press. */
export const markRoom = (r: number, room: PressRoom): number => Math.max(room.mark, r + BEYOND)

/** A name's box with the room round it. */
export const nameRoom = ({ x, y, width, height }: PressBox, room: PressRoom, exact = false): PressBox => {
  const by = exact ? 0 : room.name
  return { x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by }
}

/** How far a point is from a box, none inside it. */
const outside = (box: PressBox, x: number, y: number): number =>
  Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height))

/**
 * What a press at (x, y) opens: the mark it's on, the one whose middle is
 * nearest where marks overlap; else the name it's on; else whatever has
 * room there and the nearest edge, a mark's or a name's. Null when it's on
 * nothing, and the press is the ground's.
 */
export function pressed<T>(targets: Iterable<PressTarget<T>>, x: number, y: number, room: PressRoom): T | null {
  let best: T | null = null
  let rank = Infinity
  let least = Infinity
  const offer = (pick: T, order: number, distance: number) => {
    if (order > rank || (order === rank && distance >= least)) return
    best = pick
    rank = order
    least = distance
  }
  for (const { pick, mark, name, exact } of targets) {
    if (mark) {
      const from = Math.hypot(mark.x - x, mark.y - y)
      if (from <= Math.max(mark.r, ON)) offer(pick, 0, from)
      else if (from <= markRoom(mark.r, room)) offer(pick, 2, from - mark.r)
    }
    if (name) {
      const from = outside(name, x, y)
      if (from === 0) offer(pick, 1, 0)
      else if (!exact && from <= room.name) offer(pick, 2, from)
    }
  }
  return best
}
