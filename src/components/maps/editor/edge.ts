import type L from 'leaflet'

import type { MapData } from '@/maps/data'
import type { Point } from '@/maps/geo'

import { worldBeside, worldOf } from '../leaflet/copies'
import type { Editor } from '../state'

/**
 * The tools at the world's edge. The map repeats the world east and west
 * and every copy of it looks the same, so a point can be put down in any:
 * it's the same spot of the real world, and what's drawn stands in the
 * copy it was drawn in, counted from where the map opened
 * (../leaflet/copies.ts), as the reader pans and the map re-bases. What
 * can't be is one thing on both sides of a seam, since the game's world
 * ends there: joined up in the real world, its points would run right
 * across it. So a click that would add to what's drawn from another copy
 * adds nothing, a drag stops at the seam, and a note beside the spot says
 * why (./EdgeNote.tsx).
 */

/** What can't cross the edge, for the note to name. */
export type EdgeOf = 'road' | 'line' | 'area' | 'outline' | 'traced' | 'pin'

/** Why, in the note's words. */
export const EDGE_WORDS: Record<EdgeOf, string> = {
  road: 'The world ends at the dashed line, so a road can’t cross it.',
  line: 'The world ends at the dashed line, so a line can’t cross it.',
  area: 'The world ends at the dashed line, so an area can’t cross it.',
  outline: 'The world ends at the dashed line, so an outline can’t cross it.',
  // An outline begun, and a pin put down, on the other side from the rest of the place.
  traced: 'The world ends at the dashed line, so the outline has to be on the pin’s side.',
  pin: 'The world ends at the dashed line, so the pin has to be on the outline’s side.',
}

/** The editor's tools on the map say where they can't go: the spot, in which copy of the world, and what for. */
export type OnEdge = (at: Point, world: number, what: EdgeOf) => void

/** What a click just now would be joined to, so must stay on its side of the edge; null when the point it makes stands alone. */
export function joinedTo(editor: Editor): EdgeOf | null {
  switch (editor.kind) {
    case 'place':
      if (editor.placing) return editor.draft.outline.length ? 'pin' : null
      if (editor.draft.outline.length) return 'outline'
      return editor.draft.point ? 'traced' : null
    case 'road':
      return editor.draft.line.length ? 'road' : null
    case 'view':
      return editor.pending.length ? (editor.tool === 'area' ? 'area' : 'line') : null
    default:
      return null
  }
}

/** The point what's drawn stands by: the one the next click joins, or the one the tools' handles are on. Null when there's none. */
function standing(editor: Editor, data: MapData): Point | null {
  switch (editor.kind) {
    case 'place':
      return editor.draft.outline.at(-1) ?? editor.draft.point
    case 'road':
      return editor.draft.line.at(-1) ?? null
    case 'event': {
      const { place, point } = editor.draft
      return (place != null ? data.places.find((candidate) => candidate.id === place)?.point : null) ?? point
    }
    case 'view': {
      const last = editor.pending.at(-1)
      if (last) return last
      const chosen = editor.tool === 'select' && editor.selected != null ? editor.draft.drawings[editor.selected] : null
      if (!chosen) return null
      return chosen.kind === 'line' || chosen.kind === 'area' ? (chosen.points.at(-1) ?? null) : chosen.at
    }
    default:
      return null
  }
}

/**
 * The copy of the world the tools draw in: the one last drawn in (`held`),
 * as long as what's drawn is on the page there; else wherever it's on the
 * page, or nearest it (a lap round the map, a thing opened to be edited).
 */
export function worldOfTools(map: L.Map, editor: Editor, data: MapData, held: number | null): number {
  const at = standing(editor, data)
  return at ? worldBeside(map, at, held) : (held ?? worldOf(map))
}
