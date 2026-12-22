import type { Point } from '@/maps/geo'
import type { Drawing } from '@/maps/registry'

import type { Editor } from '../state'

/** The points without the doubles a double click leaves at the end. */
function undoubled(points: Point[]): Point[] {
  const out = [...points]
  while (out.length > 1 && out.at(-1)![0] === out.at(-2)![0] && out.at(-1)![1] === out.at(-2)![1]) out.pop()
  return out
}

/**
 * The editor with the line in hand finished — a road, a place's outline, a
 * view's line or area — by Enter, a double click or a click on its last
 * point. Null when nothing is being drawn, or too little of it to stand.
 */
export function finished(editor: Editor): Editor | null {
  switch (editor.kind) {
    case 'road':
      return editor.drawing ? { ...editor, drawing: false, draft: { ...editor.draft, line: undoubled(editor.draft.line) } } : null
    case 'place':
      return editor.tracing ? { ...editor, tracing: false, draft: { ...editor.draft, outline: undoubled(editor.draft.outline) } } : null
    case 'view': {
      const { draft, ink, weight, arrow, curve } = editor
      const points = undoubled(editor.pending)
      const area = editor.tool === 'area'
      if ((!area && editor.tool !== 'line') || points.length < (area ? 3 : 2)) return null
      const drawing: Drawing = area ? { kind: 'area', points, ink } : { kind: 'line', points, ink, weight, arrow, curve }
      return { ...editor, pending: [], selected: draft.drawings.length, vertex: null, draft: { ...draft, drawings: [...draft.drawings, drawing] } }
    }
    default:
      return null
  }
}
