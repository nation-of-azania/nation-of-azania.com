/**
 * A UTC day in five-minute slots, and a bit for each of its 288 as base64:
 * how who was online (src/lib/presence.ts) and which readings were made
 * (src/govsec/record.ts) are kept. Pure.
 */

export const SLOT_MINUTES = 5
export const SLOTS = (24 * 60) / SLOT_MINUTES
const BYTES = SLOTS / 8

export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
export const slotOf = (ms: number): number => Math.floor((ms % 86_400_000) / (SLOT_MINUTES * 60_000))

export function bitsOf(packed: string | undefined): Uint8Array {
  const bytes = new Uint8Array(BYTES)
  if (!packed) return bytes
  try {
    const text = atob(packed)
    for (let i = 0; i < Math.min(BYTES, text.length); i++) bytes[i] = text.charCodeAt(i)
  } catch {
    // An unreadable entry counts as none.
  }
  return bytes
}

export function packBits(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

export const hasSlot = (bytes: Uint8Array, slot: number): boolean => Boolean(bytes[slot >> 3] & (1 << (slot & 7)))
