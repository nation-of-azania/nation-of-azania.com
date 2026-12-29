import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { SERVERS_OWN } from '../collections/maps/shared'

/**
 * Content, not schema: places whose own description already says they're
 * still being built carry the mark for it from now on (Places →
 * underConstruction). Their words stay as their people wrote them. Run
 * once; whoever keeps the place takes the mark off when it's finished.
 */
const SAYS_SO = /\bunder construction\b|\bWIP\b/i

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Nothing to mark on a fresh database, and reading it through the local
  // API would expect columns that later migrations add.
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) return
  const { docs } = await payload.find({ collection: 'places', where: { description: { exists: true } }, depth: 0, pagination: false, req })
  for (const place of docs) {
    if (place.underConstruction || !SAYS_SO.test(place.description ?? '')) continue
    await payload.update({ collection: 'places', id: place.id, data: { underConstruction: true }, depth: 0, req, context: { [SERVERS_OWN]: true } })
    payload.logger.info(`[under construction] marked "${place.name}"`)
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {}
