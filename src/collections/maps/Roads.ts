import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, CollectionConfig, PayloadRequest } from 'payload'

import { isEditorOrAdmin } from '../../access'
import { createMapFeature, editMapFeature, readMapFeature, removeMapFeature, mapRightsFor, mayDrawInTown } from '../../access/maps'
import { isPoint, pathLength, roadCourse, samplePath, type Point } from '../../maps/geo'
import { followMoves, sharedInto, snapToRoads, type JunctionRoad } from '../../maps/junctions'
import { followLaneEnds, HAS_LANES, lanesProblem, parseLanes } from '../../maps/lanes'
import { options, ROAD_KINDS, ROAD_SHAPES, type RoadKind } from '../../maps/registry'
import { parseWidths, widthsOnGround, widthsProblem } from '../../maps/waters'
import { builtProblem, keptOnGround, parseBuilt, settled } from '../../maps/works'
import { authorshipFields, emptyOldTrash, JUNCTIONS, pathField, SERVERS_OWN, placeOnMap, standingFields, townField, wholePaths } from './shared'

/** A curved road's sharp corners: indices of its inner points. */
const cornersOf = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((index): index is number => Number.isInteger(index)) : []

const lineOf = (value: unknown): Point[] => (Array.isArray(value) && value.every(isPoint) ? (value as Point[]) : [])
const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : typeof (value as { id?: unknown } | null)?.id === 'number' ? (value as { id: number }).id : null
const kindOf = (value: unknown): RoadKind => (typeof value === 'string' && value in ROAD_KINDS ? (value as RoadKind) : 'street')

type Other = JunctionRoad & { town: number | null; by: number | null }

/** Every road but one, as junctions are worked out from (src/maps/junctions.ts), with its town. */
async function otherRoads(req: PayloadRequest, except: unknown): Promise<Other[]> {
  const { docs } = await req.payload.find({
    collection: 'roads',
    pagination: false,
    depth: 0,
    select: { kind: true, line: true, shape: true, corners: true, town: true, lanes: true, createdBy: true },
    req,
  })
  return docs
    .filter((road) => road.id !== except)
    .map((road) => ({
      id: road.id,
      kind: kindOf(road.kind),
      line: lineOf(road.line),
      shape: road.shape === 'curved' ? 'curved' : 'straight',
      corners: cornersOf(road.corners),
      lanes: parseLanes(road.lanes),
      town: idOf(road.town),
      by: idOf(road.createdBy),
    }))
}

/**
 * A point drawn on another road (within a block of it) is set on it
 * exactly, on its node when one is near: so a street drawn to end on
 * another meets it at one spot (src/maps/junctions.ts → snapToRoads).
 */
const snapPoints: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  if (req.context[JUNCTIONS] || req.context[SERVERS_OWN] || data.deletedAt || originalDoc?.deletedAt || !Array.isArray(data.line)) return data
  const line = lineOf(data.line)
  if (line.length < 2) return data
  data.line = snapToRoads({ id: originalDoc?.id, line }, await otherRoads(req, originalDoc?.id))
  return data
}

/**
 * Junctions are nodes both roads share. Once a road is saved, every other
 * road its points lie on takes those points too, and the other roads'
 * points where it had one that was dragged follow it, where the drawer may
 * change those roads (a mayor's street dragged off a national road comes
 * apart from it instead). The other roads are saved flagged (JUNCTIONS), so
 * nothing about them is checked or stamped as the drawer's own, and their
 * own saves share nothing further.
 */
const shareNodes: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  if (req.context[JUNCTIONS] || req.context[SERVERS_OWN] || doc.deletedAt) return doc
  const line = lineOf(doc.line)
  if (line.length < 2) return doc
  const others = await otherRoads(req, doc.id)
  const rights = await mapRightsFor(req)
  const mayChange = (road: JunctionRoad) => !req.user || mayDrawInTown(rights, (road as Other).town ?? null) || (road as Other).by === req.user.id
  const changed = new Map<Other['id'], { line: Point[]; corners?: number[] }>()
  if (operation === 'update') {
    for (const moved of followMoves(lineOf(previousDoc?.line), line, others, mayChange)) {
      changed.set(moved.id, { line: moved.line })
      const other = others.find((road) => road.id === moved.id)
      if (other) other.line = moved.line
    }
  }
  for (const shared of sharedInto({ id: doc.id, line }, others)) changed.set(shared.id, { line: shared.line, corners: shared.corners })
  if (operation === 'update') {
    // The ends of other roads lying on this one's lanes (a slip road, a ramp) follow their lanes to where they now lie.
    const shapeOf = (value: unknown): 'curved' | 'straight' => (value === 'curved' ? 'curved' : 'straight')
    const before = { id: doc.id, line: lineOf(previousDoc?.line), shape: shapeOf(previousDoc?.shape), corners: cornersOf(previousDoc?.corners), lanes: parseLanes(previousDoc?.lanes) }
    const after = { id: doc.id, line, shape: shapeOf(doc.shape), corners: cornersOf(doc.corners), lanes: parseLanes(doc.lanes) }
    const current = others.map((road) => ({ ...road, line: changed.get(road.id)?.line ?? road.line }))
    for (const moved of followLaneEnds(before, after, current, mayChange)) changed.set(moved.id, { ...changed.get(moved.id), line: moved.line })
  }
  if (!changed.size) return doc
  const before = req.context[JUNCTIONS]
  try {
    for (const [id, data] of changed) {
      await req.payload.update({ collection: 'roads', id: Number(id), data, depth: 0, req, overrideAccess: true, context: { [JUNCTIONS]: true } })
    }
  } finally {
    req.context[JUNCTIONS] = before
  }
  return doc
}

/** A road as it's laid: its points, and the course through them. */
const laidOf = (doc: Record<string, unknown>) => {
  const line = lineOf(doc.line)
  return { line, course: roadCourse(line, doc.shape === 'curved' ? 'curved' : 'straight', cornersOf(doc.corners)) }
}

/**
 * What's done of a road under construction (src/maps/works.ts), and how
 * wide a waterway is (src/maps/waters.ts): kept in order and within the
 * road, and nothing of the first once it's all done, nor of the second for
 * a road. A save that changes the course and says nothing of them (a node
 * shared into the road, or a drag that follows another's) leaves them where
 * they lie on the ground.
 */
const keepWorks: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const doc = { ...originalDoc, ...data }
  // A value that's none is left for its field to refuse.
  const built = parseBuilt(doc.built)
  const widths = kindOf(doc.kind) === 'canal' ? parseWidths(doc.widths) : null
  if (kindOf(doc.kind) !== 'canal' && data.widths) data.widths = null
  if (!built) data.openEnded = false
  if (!built && !widths) return data
  const after = laidOf(doc)
  const before = originalDoc ? laidOf(originalDoc) : after
  const moved = JSON.stringify(before.course) !== JSON.stringify(after.course)
  const unsaid = (now: unknown, was: unknown) => moved && JSON.stringify(now) === JSON.stringify(was)
  if (built) data.built = settled(unsaid(built, parseBuilt(originalDoc?.built)) ? keptOnGround(built, before, after) : built, pathLength(after.course), doc.openEnded === true)
  if (widths) data.widths = unsaid(widths, parseWidths(originalDoc?.widths)) ? widthsOnGround(widths, before, after) : widths
  return data
}

/**
 * Roads, railways and waterways on Azania Maps: a line with a name and a
 * class. A road inside one town belongs to it and its mayors; one that runs
 * between towns is national, for cartographers and staff.
 */
export const Roads: CollectionConfig = {
  slug: 'roads',
  labels: { singular: 'Road', plural: 'Roads' },
  admin: {
    useAsTitle: 'name',
    group: 'Azeegle Maps',
    defaultColumns: ['name', 'kind', 'town', 'updatedAt'],
    description: 'Drawn on Azeegle Maps (/maps) by mayors and cartographers.',
  },
  access: {
    read: readMapFeature,
    // Past saves, those undone among them: staff.
    readVersions: isEditorOrAdmin,
    create: createMapFeature,
    update: editMapFeature,
    delete: removeMapFeature,
  },
  // Taken away is kept a month, and can be put back (src/maps/standing.ts → TRASH_DAYS).
  trash: true,
  versions: { maxPerDoc: 25 },
  hooks: {
    beforeValidate: [wholePaths('line', 'built', 'widths')],
    beforeChange: [
      snapPoints,
      // Judged along the course as drawn, curves included, so a bend can't leave the claims.
      placeOnMap((doc) => {
        const line = Array.isArray(doc.line) && doc.line.every(isPoint) ? (doc.line as Point[]) : []
        return samplePath(roadCourse(line, doc.shape === 'curved' ? 'curved' : 'straight', cornersOf(doc.corners)))
      }),
      wholePaths('line', 'built', 'widths'),
      keepWorks,
    ],
    afterChange: [shareNodes, emptyOldTrash],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      maxLength: 80,
      admin: { description: 'Optional: plenty of paths have no name.' },
    },
    { name: 'kind', type: 'select', required: true, defaultValue: 'street', options: options(ROAD_KINDS) },
    pathField({ name: 'line', required: true, min: 2, description: 'The road’s points, [[x, z], …] in blocks.' }),
    {
      name: 'shape',
      type: 'select',
      required: true,
      defaultValue: 'straight',
      options: options(ROAD_SHAPES),
      admin: { description: 'Curved roads bend smoothly through their points, one bend flowing into the next.' },
    },
    {
      name: 'corners',
      type: 'json',
      admin: {
        condition: (data) => data?.shape === 'curved',
        description: 'In a curved road, the points that stay sharp turns (as at a junction), by position: [2, 5].',
      },
      validate: (value: unknown, { siblingData }: { siblingData: { line?: unknown } }) => {
        if (value == null) return true
        const inner = Array.isArray(siblingData?.line) ? siblingData.line.length - 2 : 0
        return (
          (Array.isArray(value) &&
            value.every((index) => Number.isInteger(index) && index >= 1 && index <= inner) &&
            new Set(value).size === value.length) ||
          'Positions of the road’s inner points, each once.'
        )
      },
    },
    {
      name: 'lanes',
      type: 'json',
      admin: {
        condition: (data) => !data?.kind || HAS_LANES.has(data.kind),
        description:
          'Optional: the road’s cross-section as built, left to right looking along it the way it was drawn: lanes (width, dir with/against/both), lines (dashed/solid), strips (grass/paved: a median between lanes, a verge beside them) and pavements, in blocks; the drawn line always runs down the middle of the lanes. Changes along the road (changes: at and over, in blocks along it, to other parts) narrow or widen it. Set in the road editor on Azeegle Maps (src/maps/lanes.ts).',
      },
      validate: (value: unknown) => lanesProblem(value) ?? true,
      hooks: {
        // Kept as built (half blocks, known parts), and nothing for a railway or a waterway.
        beforeChange: [
          ({ value, siblingData, originalDoc }) => {
            // Not sent (a node shared into the road, say): left as it is.
            if (value === undefined) return value
            const kind = String(siblingData?.kind ?? originalDoc?.kind ?? 'street')
            return HAS_LANES.has(kind) ? parseLanes(value) : null
          },
        ],
      },
    },
    {
      // Under construction, and how far it is; empty for a road that's finished (src/maps/works.ts).
      name: 'built',
      type: 'json',
      admin: {
        description:
          'Only for a road, railway or river still under construction: the stretches that are done, [[from, to], …] in blocks along its course ([] when none is yet). Empty once it’s finished. Set in the road editor on Azeegle Maps.',
      },
      validate: (value: unknown) => builtProblem(value) ?? true,
    },
    {
      // How far it goes isn't decided: then nobody says how much is left (src/maps/works.ts).
      name: 'openEnded',
      type: 'checkbox',
      label: 'Its full length isn’t decided',
      defaultValue: false,
      admin: { condition: (data) => Array.isArray(data?.built), description: 'For one under construction that may go on past what’s drawn. It’s finished only when someone says so.' },
    },
    {
      // How wide a river or a canal is; empty for one drawn as a stream (src/maps/waters.ts).
      name: 'widths',
      type: 'json',
      admin: {
        condition: (data) => data?.kind === 'canal',
        description: 'Optional: how wide it is, [[at, blocks], …]: so many blocks along its course, so many wide, eased between two. One is enough for the same width all along.',
      },
      validate: (value: unknown) => widthsProblem(value) ?? true,
    },
    townField,
    ...authorshipFields,
    ...standingFields,
  ],
}
