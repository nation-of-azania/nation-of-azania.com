import { PLACE_CATEGORIES, type PlaceCategory, type PlaceGroup } from '../maps/registry'

/**
 * What a stamp of Azeegle Pass looks like, which nobody chooses: its shape
 * says what kind of place it is, its ink which town, and how it was pressed
 * (the tilt, the wear, a second strike) follows from the stamp's number, so
 * a stamp looks the same wherever and whenever it's drawn. Pure; the
 * drawing is src/components/pass/Stamp.tsx.
 */

export type StampShape = 'round' | 'ticket' | 'oval' | 'box' | 'lozenge' | 'plate' | 'arch' | 'scallop' | 'hex' | 'sun' | 'event'

/** What a stamp is of: a kind of place, or an event (src/pass/pass.ts → StampKind). */
type Kind = PlaceCategory | 'event'

const SHAPE_OF: Record<PlaceGroup, StampShape> = {
  food: 'round',
  shopping: 'ticket',
  stay: 'oval',
  civic: 'box',
  culture: 'lozenge',
  learning: 'plate',
  transport: 'arch',
  outdoors: 'scallop',
  industry: 'hex',
  other: 'sun',
}

/** An event's is none of the places' ten: a burst with the day on a band across it, a souvenir of having been there that day. */
export const shapeOf = (category: Kind): StampShape => (category === 'event' ? 'event' : SHAPE_OF[PLACE_CATEGORIES[category]?.group ?? 'other'])

/** What a stamp is of, in words: "Café", "Event". */
export const kindLabel = (category: Kind): string => (category === 'event' ? 'Event' : (PLACE_CATEGORIES[category]?.label ?? 'Place'))

/** The kind in a word or two, for a stamp's rim: "Bar or tavern" is BAR, "Airfield (elytra)" AIRFIELD. */
export const kindWord = (category: Kind): string =>
  kindLabel(category)
    .replace(/\s+(or|\().*$/, '')
    .replace(/^Nether /, '')
    .toUpperCase()

/** The paper of a pass, and what's printed on it. */
export const PAPER = { page: '#f4eddc', edge: '#e6dcc3', ink: '#1d2a33', mute: '#5a533d', line: '#b3a47d' } as const

/** The towns that had an ink from the first day keep it. */
const TOWN_INKS: Record<string, string> = {
  oasis: '#935400',
  georgetown: '#1c6a3d',
  bloemfontein: '#b3400d',
  girlietown: '#a32a62',
  'new patown': '#14508c',
  potatoville: '#6a4a2c',
  niflheim: '#0d5d69',
}
/** Every other town, in Azania or abroad, gets one of these by its name. All read on the paper. */
const MORE_INKS = ['#7a2e8a', '#8a1c2b', '#2f5d1e', '#1f3f8f', '#8a4a00', '#005f56', '#5a3a8c', '#9c2f4a', '#3d5a1a', '#1d5c7a', '#7a3b1e', '#4a4a9c'] as const
/** A place between towns. */
const NO_TOWN_INK = '#2e333c'

/** A small, even hash of a string or a number: the same in every browser and on the server. */
export function hashOf(value: string | number): number {
  const text = String(value)
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  hash ^= hash >>> 15
  hash = Math.imul(hash, 2246822507)
  hash ^= hash >>> 13
  return hash >>> 0
}

const townKey = (town: string) => town.trim().replace(/_/g, ' ').replace(/\s+/g, ' ').toLowerCase()

export const inkOf = (town: string | null): string => {
  if (!town?.trim()) return NO_TOWN_INK
  const key = townKey(town)
  return TOWN_INKS[key] ?? MORE_INKS[hashOf(key) % MORE_INKS.length]
}

export type Wear = {
  /** Degrees off straight. */
  tilt: number
  /** Which of the three rubbers' textures. */
  grain: 1 | 2 | 3
  /** How hard it was pressed: the ink's strength. */
  press: number
  /** The side that barely took, as an angle; null for an even press. */
  fade: number | null
  /** Pressed twice, a hair apart. */
  twice: boolean
}

/** What a stamp's wear goes by: what it's of and the month, so it looks the same in its holder's pass and in the pass as they show it. */
export const seedOf = (stamp: { name: string; category: string; town: string | null }, date: string | null): string => [stamp.name, stamp.category, stamp.town ?? '', (date ?? '').slice(0, 7)].join('|')

/** How a stamp came out, from its seed. */
export function wearOf(seed: number | string): Wear {
  const hash = hashOf(`stamp-${seed}`)
  const part = (shift: number, of: number) => (hash >>> shift) % of
  return {
    tilt: (part(0, 15) - 7) * 1.1,
    grain: ((part(4, 3) + 1) as Wear['grain']),
    press: 0.8 + part(8, 5) * 0.04,
    fade: part(12, 4) === 0 ? part(16, 12) * 30 : null,
    twice: part(20, 9) === 0,
  }
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** As a stamp prints it: "29 DEC 2026" of a day, "DEC 2026" of a month. */
export const stampDate = (on: string): string => {
  const [year, month, day] = on.split('-')
  return `${day ? `${Number(day)} ` : ''}${MONTHS[Number(month) - 1] ?? ''} ${year}`.trim()
}
/** As a sentence says it: "29 December 2026", "December 2026". */
export const spokenDate = (on: string): string => {
  const [year, month, day] = on.split('-')
  return `${day ? `${Number(day)} ` : ''}${MONTH_NAMES[Number(month) - 1] ?? ''} ${year}`.trim()
}

// ── Fitting a name ───────────────────────────────────────────────────────────

/** Whether it's all in the letters the stamp's own face has. */
export const isLatin = (text: string): boolean => !/[^\u0000-\u024f\u2010-\u2027]/.test(text)

/** How wide a line will come out, near enough, in px at `size`: there's no measuring on the server. */
export function widthOf(text: string, size: number, stretch = 85, spacing = 0.04): number {
  let units = 0
  let count = 0
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    count++
    if (code > 0x2e7f) units += 1.4
    else if (code > 0x024f) units += 1.05
    else if ('MW@'.includes(char)) units += 1.25
    else if ("I·.,:;!'’| ".includes(char)) units += 0.45
    else units += 1
  }
  return units * size * 0.74 * (stretch / 100) + count * size * spacing
}

export type Fitted = { lines: string[]; size: number }

/** Every way of cutting the words into `count` lines, the evenest first. */
function cuts(words: string[], count: number, measure: (line: string) => number): string[] | null {
  if (words.length < count) return null
  // The pieces of one long word go back together without a space (they begin with a word joiner).
  const join = (part: string[]) => part.join(' ').replace(/ \u2060/g, '').replace(/\u2060/g, '')
  let best: { lines: string[]; widest: number } | null = null
  const consider = (lines: string[]) => {
    const widest = Math.max(...lines.map(measure))
    if (!best || widest < best.widest) best = { lines, widest }
  }
  if (count === 1) consider([join(words)])
  else if (count === 2) for (let a = 1; a < words.length; a++) consider([join(words.slice(0, a)), join(words.slice(a))])
  else
    for (let a = 1; a < words.length - 1; a++)
      for (let b = a + 1; b < words.length; b++) consider([join(words.slice(0, a)), join(words.slice(a, b)), join(words.slice(b))])
  return (best as { lines: string[] } | null)?.lines ?? null
}

/**
 * A name on up to `most` lines within a box: as large as fits, down to
 * `floor`; past that the lines are squeezed by the drawing, and past what a
 * squeeze can carry the end is left off with an ellipsis. Any name fits,
 * from "Inn" to the eighty characters a place may have.
 */
export function fitName(name: string, box: { width: number; height: number; size: number; floor?: number; most?: number; stretch?: number }): Fitted {
  const { width, height, size, floor = 8.5, most = 3, stretch = 85 } = box
  const text = name.trim().replace(/\s+/g, ' ').toUpperCase() || '·'
  const at1 = (line: string) => widthOf(line, 1, stretch)
  // A word too long for a line of its own at the smallest size is cut where it must be.
  const longest = (width * 1.15) / floor
  const words = text.split(' ').flatMap((word) => {
    if (at1(word) <= longest) return [word]
    const chars = [...word]
    const per = Math.max(1, Math.floor(chars.length / Math.ceil(at1(word) / longest)))
    const parts: string[] = []
    for (let index = 0; index < chars.length; index += per) parts.push((index ? '\u2060' : '') + chars.slice(index, index + per).join(''))
    return parts
  })
  let chosen: Fitted | null = null
  for (let count = 1; count <= most; count++) {
    const lines = cuts(words, count, at1)
    if (!lines) break
    const widest = Math.max(...lines.map(at1))
    const fitted = Math.min(size, width / widest, height / (count * 1.1))
    if (!chosen || fitted > chosen.size + 0.25) chosen = { lines, size: fitted }
    if (fitted >= size) break
  }
  const fitted = chosen ?? { lines: [text], size: floor }
  if (fitted.size >= floor) return { lines: fitted.lines, size: Math.round(fitted.size * 2) / 2 }
  // Smaller than can be read: keep the floor, and what a squeeze to two thirds can't carry goes.
  const room = (width * 1.5) / floor
  const lines = fitted.lines.map((line) => {
    if (at1(line) <= room) return line
    const chars = [...line]
    while (chars.length > 1 && at1(`${chars.join('')}…`) > room) chars.pop()
    return `${chars.join('').trimEnd()}…`
  })
  return { lines, size: Math.min(floor, height / (lines.length * 1.1)) }
}
