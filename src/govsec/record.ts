import type { Point } from '../maps/geo'
import type { LivePlayer } from '../maps/players'
import { bitsOf, hasSlot, packBits } from '../maps/slots'

/**
 * Where players were seen on the Rulercraft map, as Azeegle GovSec keeps it
 * (src/lib/govsec.ts): for each day (UTC) and player, the chunk they stood
 * in at each reading, six bytes a sighting, and which of the day's 288
 * five-minute slots were read at all, so that "not seen" can be told from
 * "nobody looked". Only what the server's public map shows, and no finer
 * than a chunk. Pure.
 */

/** One player at one reading: the day's five-minute slot, and the chunk. */
export type Sighting = { slot: number; cx: number; cz: number }
/** `{ [name]: base64 of six bytes a sighting: slot, chunk x, chunk z }`, in the slots' order. */
export type DaySightings = Record<string, string>
/** A day as the cache and the database hold it: the sightings, and a bit for each slot read. */
export type DayRecord = { read: string; sightings: DaySightings }

const BYTES = 6
export const EMPTY_DAY: DayRecord = { read: '', sightings: {} }

export const chunkOf = (block: number): number => Math.floor(block / 16)
/** The middle of a chunk, in blocks. */
export const middleOf = ({ cx, cz }: Pick<Sighting, 'cx' | 'cz'>): Point => [cx * 16 + 8, cz * 16 + 8]

export function packSightings(sightings: Sighting[]): string {
  const view = new DataView(new ArrayBuffer(sightings.length * BYTES))
  sightings.forEach(({ slot, cx, cz }, i) => {
    view.setUint16(i * BYTES, slot)
    view.setInt16(i * BYTES + 2, cx)
    view.setInt16(i * BYTES + 4, cz)
  })
  return packBits(new Uint8Array(view.buffer))
}

export function unpackSightings(packed: string | undefined): Sighting[] {
  if (!packed) return []
  try {
    const bytes = Uint8Array.from(atob(packed), (char) => char.charCodeAt(0))
    const view = new DataView(bytes.buffer)
    return Array.from({ length: Math.floor(bytes.length / BYTES) }, (_, i) => ({
      slot: view.getUint16(i * BYTES),
      cx: view.getInt16(i * BYTES + 2),
      cz: view.getInt16(i * BYTES + 4),
    }))
  } catch {
    return []
  }
}

/** Two records of one day as one; where both saw a player in a slot, `b`'s word stands. */
export function mergeRecords(a: DayRecord, b: DayRecord): DayRecord {
  const read = bitsOf(a.read)
  bitsOf(b.read).forEach((byte, i) => (read[i] |= byte))
  const sightings = { ...a.sightings }
  for (const [name, packed] of Object.entries(b.sightings)) {
    const bySlot = new Map([...unpackSightings(sightings[name]), ...unpackSightings(packed)].map((one) => [one.slot, one]))
    sightings[name] = packSightings([...bySlot.values()].sort((one, other) => one.slot - other.slot))
  }
  return { read: packBits(read), sightings }
}

/** The day with one more reading of the map: who was where in `slot`. */
export function withReading(day: DayRecord, players: Pick<LivePlayer, 'name' | 'x' | 'z'>[], slot: number): DayRecord {
  const read = bitsOf('')
  read[slot >> 3] |= 1 << (slot & 7)
  return mergeRecords(day, {
    read: packBits(read),
    sightings: Object.fromEntries(players.map(({ name, x, z }) => [name, packSightings([{ slot, cx: chunkOf(x), cz: chunkOf(z) }])])),
  })
}

/** The slots read, in order. */
export function slotsRead(read: string): number[] {
  const bytes = bitsOf(read)
  return Array.from({ length: bytes.length * 8 }, (_, slot) => slot).filter((slot) => hasSlot(bytes, slot))
}

/** What's left of a day once its positions are let go: how many readings each player was in. */
export const countsOf = (sightings: DaySightings): Record<string, number> =>
  Object.fromEntries(Object.entries(sightings).map(([name, packed]) => [name, unpackSightings(packed).length]))

export const isDayRecord = (value: unknown): value is DayRecord => {
  const day = value as DayRecord | null
  return Boolean(day && typeof day.read === 'string' && day.sightings && typeof day.sightings === 'object' && !Array.isArray(day.sightings))
}
