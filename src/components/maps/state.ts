import type { Ware } from '@/business/rules'
import type { Described } from '@/lib/describe'
import type { MapPhoto } from '@/maps/data'
import type { Point, RoadShape } from '@/maps/geo'
import type { AreaColour } from '@/maps/palette'
import type { PhotoOwner } from '@/maps/photos'
import { sameLanes, type RoadLanes } from '@/maps/lanes'
import type { WidthSpot } from '@/maps/waters'
import { type Laid, type Stretch } from '@/maps/works'
import type { Drawing, Ink, MapLayer, PlaceCategory, RoadKind, ViewAspect } from '@/maps/registry'

import { samePoints } from './editor/points'

/**
 * What the editor on /maps is doing, if anything: one of these at a time,
 * held by the shell (./MapsShell.tsx), drawn by the scene (./MapScene.tsx)
 * and edited in the panel (./editor). Geometry lives in blocks, like the
 * collections; the scene projects it.
 */

/**
 * A photo in a draft: a place's, a town's, the nation's, or one abroad. One it has
 * already is `saved`. One just picked is `file`: scaled down in the
 * browser (editor/scale.ts) and kept here until the draft is saved, when
 * it's sent with its description; so a photo picked and taken off again,
 * or a form abandoned, leaves nothing in Media.
 */
export type DraftPhoto = {
  /** Its own for as long as the draft lives: the row's key. */
  key: string
  saved: MapPhoto | null
  file: { blob: Blob; name: string; width: number; height: number; /** The file's weight as picked. */ before: number } | null
  /** Its description, written here until it's sent; a saved photo's is its own. */
  alt: string
  state: 'idle' | 'sending' | 'failed'
  /** Why it wasn't sent, in the server's words. */
  error: string | null
}

export const savedPhoto = (photo: MapPhoto): DraftPhoto => ({
  key: `saved-${photo.id}`,
  saved: photo,
  file: null,
  alt: photo.alt,
  state: 'idle',
  error: null,
})

/** A ware as it's typed in a row of the editor: its name may be empty until it's saved. */
export type WareRow = Ware
/** The rows as they're sent: those with an item, tidied. */
export const waresOf = (rows: WareRow[]): Ware[] =>
  rows.flatMap(({ item, chest }) => (item.trim() ? [{ item: item.trim(), chest }] : []))
export const rowsOf = (wares: Ware[]): WareRow[] => wares.map((ware) => ({ ...ware }))

export type PlaceDraft = {
  name: string
  category: PlaceCategory
  description: string
  /** When it's open, in a few words. */
  hours: string
  /** What it sells, a row for each thing; kept whatever its category becomes. */
  wares: WareRow[]
  /** The company it belongs to (Azeegle Business), by id. */
  company: number | null
  /** Not finished yet. */
  underConstruction: boolean
  y: string
  point: Point | null
  outline: Point[]
  /** The outline's colour on the map; null for its category's. */
  areaColour: AreaColour | null
  /** In their order: the first is the lead. */
  photos: DraftPhoto[]
}

export type RoadDraft = {
  name: string
  kind: RoadKind
  line: Point[]
  /** Straight from point to point (the everyday choice), or curved smoothly through them. */
  shape: RoadShape
  /** In a curved road, the points kept as sharp turns, by index. */
  corners: number[]
  /** Its cross-section as built (src/maps/lanes.ts), or none: most roads have none. */
  lanes: RoadLanes | null
  /**
   * Under construction: the stretches that are done, and the course they were set on (src/maps/works.ts); null for a
   * finished one, as most are. Read and set with builtOf and withBuiltAs (./editor/road.ts), which lay them on the line as it is now.
   */
  built: { stretches: Stretch[]; on: Laid } | null
  /** Under construction, and how far it goes isn't decided. */
  openEnded: boolean
  /** How wide a river or a canal is, with the course that was set on; read and set with widthsOf and withWidthsAs (./editor/road.ts). */
  widths: { spots: WidthSpot[]; on: Laid } | null
}

export type EventDraft = {
  title: string
  description: string
  startsAt: string
  endsAt: string
  host: string
  place: number | null
  point: Point | null
  article: { id: number; title: string } | null
}

export type ViewDraft = {
  title: string
  aspect: ViewAspect
  layers: MapLayer[]
  drawings: Drawing[]
}

export type HighlightTool = 'select' | 'pen' | 'line' | 'area' | 'pin' | 'text'

export type Editor =
  | {
      kind: 'place'
      id: number | null
      draft: PlaceDraft
      /** Waiting for a click to set the pin. */
      placing: boolean
      /** Clicks add points to the outline. */
      tracing: boolean
      /** The outline's point picked for more (remove), by index. */
      vertex: number | null
    }
  | {
      kind: 'road'
      id: number | null
      draft: RoadDraft
      /** Clicks add points to the line. */
      drawing: boolean
      /** The point picked for more (remove, a sharp corner, carrying on), by index. */
      vertex: number | null
      /**
       * The drawer's choice at each crossing with another road, by the
       * crossing's key (src/maps/junctions.ts → crossingKey): a junction
       * (true) or a bridge (false). A crossing not here takes its default.
       */
      junctions: Record<string, boolean>
      /**
       * The cross-section being shaped in the lanes editor, as
       * src/maps/lanes.ts → profileOf takes it: 0 the start's (the usual),
       * k the k-th change's along the road. Absent, the start's.
       */
      section?: number
      /**
       * A road under construction opens on what's done of it (editor/WorksEditor.tsx), its grips on the map and its
       * points put away; this is set while its course is being changed instead. Nothing to a finished road.
       */
      course?: boolean
    }
  | { kind: 'event'; id: number | null; draft: EventDraft; picking: boolean }
  | {
      kind: 'view'
      id: number | null
      draft: ViewDraft
      tool: HighlightTool
      ink: Ink
      weight: 1 | 2 | 3
      arrow: boolean
      /** New lines drawn as one curve through their points. */
      curve: boolean
      /** The drawing being edited (index into draft.drawings). */
      selected: number | null
      /** Of the selected line or area, the point picked for more, by index. */
      vertex: number | null
      /** Points of a line or area in progress. */
      pending: Point[]
      /** Owner, for staff editing someone else's. */
      createdBy: number | null
    }
  | { kind: 'views'; everyone: boolean }
  /** A place's words alone, for its owner. */
  | { kind: 'words'; id: number; name: string; description: string; hours: string; wares: WareRow[]; company: number | null; underConstruction: boolean }
  /** A town's description, in any nation, or a site's of Azania's: `name` is whose. */
  | { kind: 'about'; of: Described; name: string; site: boolean; text: string }
  /** A town's photos, the nation's, or a town's or a nation's abroad, at the head of its page: `name` is whose, as the editor's title says it. */
  | { kind: 'photos'; of: PhotoOwner; name: string; photos: DraftPhoto[] }

export const emptyPlace = (): PlaceDraft => ({
  name: '',
  category: 'landmark',
  description: '',
  hours: '',
  wares: [],
  company: null,
  underConstruction: false,
  y: '',
  point: null,
  outline: [],
  areaColour: null,
  photos: [],
})
export const emptyRoad = (): RoadDraft => ({
  name: '',
  kind: 'street',
  line: [],
  shape: 'straight',
  corners: [],
  lanes: null,
  built: null,
  openEnded: false,
  widths: null,
})
export const emptyEvent = (): EventDraft => ({
  title: '',
  description: '',
  startsAt: '',
  endsAt: '',
  host: '',
  place: null,
  point: null,
  article: null,
})
export const emptyView = (layers: MapLayer[]): ViewDraft => ({
  title: '',
  aspect: 'wide',
  layers,
  drawings: [],
})

/** The view editor, opened on a view to redraw it, or empty for a new one. */
export const viewEditor = (
  view: { id: number; title: string; aspect: ViewAspect; layers: MapLayer[]; drawings: Drawing[]; createdBy: number | null } | null,
  layers: MapLayer[],
): Extract<Editor, { kind: 'view' }> => ({
  kind: 'view',
  id: view?.id ?? null,
  draft: view
    ? { title: view.title, aspect: view.aspect, layers: view.layers, drawings: view.drawings }
    : emptyView(layers),
  tool: view ? 'select' : 'pen',
  ink: 'red',
  weight: 2,
  arrow: false,
  curve: false,
  selected: null,
  vertex: null,
  pending: [],
  createdBy: view?.createdBy ?? null,
})

/** Whether a click on the map is wanted by the editor just now. */
/** Whether a road's editor is marking what's done of it, not changing its course: under construction, drawn, and not asked for its course. */
export const markingWorks = (editor: Editor | null): boolean =>
  editor?.kind === 'road' && editor.draft.built != null && !editor.course && !editor.drawing && editor.draft.line.length >= 2

export function editorWantsClicks(editor: Editor | null): boolean {
  if (!editor) return false
  switch (editor.kind) {
    case 'place':
      return editor.placing || editor.tracing
    case 'road':
      return editor.drawing
    case 'event':
      return editor.picking
    case 'view':
      return editor.tool !== 'select'
    default:
      return false
  }
}

/**
 * What undo and redo step through: the shape of what's drawn — points,
 * corners, a road's lanes and what's done of it, highlights — and not the words typed beside
 * it, which the fields undo themselves. Taken from the editor after every
 * change. A road's lanes go with its line: turned about to carry on from
 * its start, the two turn together, and come back together.
 */
export type Snapshot =
  | { kind: 'place'; point: Point | null; outline: Point[] }
  | { kind: 'road'; line: Point[]; shape: RoadShape; corners: number[]; lanes: RoadLanes | null; built: RoadDraft['built']; widths: RoadDraft['widths'] }
  | { kind: 'view'; drawings: Drawing[]; pending: Point[] }

export function snapshotOf(editor: Editor | null): Snapshot | null {
  if (!editor) return null
  switch (editor.kind) {
    case 'place':
      return { kind: 'place', point: editor.draft.point, outline: editor.draft.outline }
    case 'road':
      return {
        kind: 'road',
        line: editor.draft.line,
        shape: editor.draft.shape,
        corners: editor.draft.corners,
        lanes: editor.draft.lanes,
        built: editor.draft.built,
        widths: editor.draft.widths,
      }
    case 'view':
      return { kind: 'view', drawings: editor.draft.drawings, pending: editor.pending }
    default:
      return null
  }
}

/** Whether two snapshots show the same thing, by value. */
export function sameSnapshot(a: Snapshot | null, b: Snapshot | null): boolean {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind) return false
  switch (a.kind) {
    case 'place': {
      const other = b as Extract<Snapshot, { kind: 'place' }>
      return samePoints(a.point ? [a.point] : [], other.point ? [other.point] : []) && samePoints(a.outline, other.outline)
    }
    case 'road': {
      const other = b as Extract<Snapshot, { kind: 'road' }>
      return (
        a.shape === other.shape &&
        a.corners.length === other.corners.length &&
        a.corners.every((c, i) => c === other.corners[i]) &&
        samePoints(a.line, other.line) &&
        (a.lanes === other.lanes || (a.lanes != null && other.lanes != null && sameLanes(a.lanes, other.lanes))) &&
        JSON.stringify(a.built?.stretches) === JSON.stringify(other.built?.stretches) &&
        JSON.stringify(a.widths?.spots) === JSON.stringify(other.widths?.spots)
      )
    }
    case 'view': {
      const other = b as Extract<Snapshot, { kind: 'view' }>
      return (
        samePoints(a.pending, other.pending) &&
        a.drawings.length === other.drawings.length &&
        a.drawings.every((d, i) => d === other.drawings[i])
      )
    }
  }
}

/** The editor as it was at a snapshot, keeping its words and tools; nothing stays picked that may be gone. */
export function withSnapshot(editor: Editor, snapshot: Snapshot): Editor {
  if (editor.kind === 'place' && snapshot.kind === 'place') {
    return {
      ...editor,
      vertex: null,
      draft: { ...editor.draft, point: snapshot.point, outline: snapshot.outline },
    }
  }
  if (editor.kind === 'road' && snapshot.kind === 'road') {
    return {
      ...editor,
      vertex: null,
      draft: { ...editor.draft, line: snapshot.line, shape: snapshot.shape, corners: snapshot.corners, lanes: snapshot.lanes, built: snapshot.built, widths: snapshot.widths },
    }
  }
  if (editor.kind === 'view' && snapshot.kind === 'view') {
    return {
      ...editor,
      vertex: null,
      selected: editor.selected != null && editor.selected < snapshot.drawings.length ? editor.selected : null,
      pending: snapshot.pending,
      draft: { ...editor.draft, drawings: snapshot.drawings },
    }
  }
  return editor
}
