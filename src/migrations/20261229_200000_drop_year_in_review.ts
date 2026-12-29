import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Content, not schema: takes the look back on 2026 out of the Azanian
 * Times' desk again, where ./20261229_193000_year_in_review_draft.ts had
 * left it as a draft. Only that draft, never published; its versions go
 * with it.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Nothing to drop on a fresh database, and reading it through the local
  // API would expect columns that later migrations add.
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) return
  const { docs } = await payload.find({
    collection: 'articles',
    where: { and: [{ slug: { equals: 'the-year-we-moved' } }, { _status: { equals: 'draft' } }, { publishedAt: { exists: false } }] },
    depth: 0,
    limit: 2,
    req,
  })
  if (docs.length !== 1) {
    payload.logger.info(`[year in review] ${docs.length ? 'more than one such draft' : 'no draft here'}; nothing dropped`)
    return
  }
  await payload.delete({ collection: 'articles', id: docs[0].id, depth: 0, req })
  payload.logger.info(`[year in review] dropped the draft "${docs[0].title}"`)
}

export async function down(_args: MigrateDownArgs): Promise<void> {}
