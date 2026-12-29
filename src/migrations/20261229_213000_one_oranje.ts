import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { SERVERS_OWN } from '../collections/maps/shared'
import { isPoint, pathLength, roadCourse, type Point } from '../maps/geo'
import { distanceAlong } from '../maps/lanes'
import { parseWidths, type WidthSpot } from '../maps/waters'
import { parseBuilt, type Stretch } from '../maps/works'

/**
 * Content, not schema: the Oranje was drawn as two rivers meeting end to
 * end, the first with water, the second still to be dug. They become one:
 * the older keeps its page and takes the other's points after its own, its
 * widths and what's done of it, each moved along by where the two met. The
 * other goes in the trash, from which it can be put back for a month. Done
 * only where exactly two waterways of that name meet so; a canal that
 * branches off keeps the point it shares with it.
 */
const NAME = 'Oranje'

const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
const lineOf = (value: unknown): Point[] => (Array.isArray(value) && value.every(isPoint) ? (value as Point[]) : [])
const cornersOf = (value: unknown): number[] => (Array.isArray(value) ? value.filter((c): c is number => Number.isInteger(c)) : [])
const along = <T extends Stretch | WidthSpot>(spots: T[], by: number, both: boolean): T[] => spots.map(([a, b]) => [a + by, both ? b + by : b] as T)

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Nothing to join on a fresh database, and reading it through the local
  // API would expect columns that later migrations add.
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) return
  const { docs } = await payload.find({ collection: 'roads', where: { and: [{ name: { equals: NAME } }, { kind: { equals: 'canal' } }] }, pagination: false, depth: 0, sort: 'id', req })
  const rivers = docs.map((doc) => ({
    id: doc.id,
    line: lineOf(doc.line),
    curved: doc.shape === 'curved',
    corners: cornersOf(doc.corners),
    built: parseBuilt(doc.built),
    widths: parseWidths(doc.widths),
    openEnded: doc.openEnded === true,
  }))
  const pairs = rivers.flatMap((first) =>
    rivers.filter((second) => second.id !== first.id && first.line.length > 1 && second.line.length > 1 && same(first.line.at(-1)!, second.line[0])).map((second) => ({ first, second })),
  )
  if (pairs.length !== 1) {
    payload.logger.info(`[one oranje] ${pairs.length ? 'more than one way to join them' : 'no two meeting end to end'}; nothing joined`)
    return
  }
  const { first, second } = pairs[0]
  const [kept, gone] = first.id < second.id ? [first.id, second.id] : [second.id, first.id]
  const line = [...first.line, ...second.line.slice(1)]
  const corners = [...first.corners, ...second.corners.map((c) => c + first.line.length - 1)]
  const shape = first.curved || second.curved ? 'curved' : 'straight'
  const course = roadCourse(line, shape, corners)
  const length = pathLength(course)
  const joint = distanceAlong(course, second.line[0])
  // What's finished is done from end to end.
  const built = first.built || second.built ? [...(first.built ?? [[0, joint] as Stretch]), ...(second.built ? along(second.built, joint, true) : [[joint, length] as Stretch])] : null
  const widths = first.widths || second.widths ? [...(first.widths ?? []), ...along(second.widths ?? [], joint, false)] : null

  const context = { [SERVERS_OWN]: true }
  await payload.update({ collection: 'roads', id: kept, data: { line, corners, shape, built, widths, openEnded: second.openEnded }, depth: 0, req, context })
  await payload.update({ collection: 'roads', id: gone, data: { deletedAt: new Date().toISOString() }, depth: 0, req, context })
  payload.logger.info(`[one oranje] ${first.id} and ${second.id} are one river, ${kept}: ${line.length} points, ${Math.round(length)} blocks, met at ${Math.round(joint)}`)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content: the other half can be put back from the trash.
}
