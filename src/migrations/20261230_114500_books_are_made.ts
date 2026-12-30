import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Neither schema nor content: a look before something goes. For half a day
 * every town had a stamp book of its own accord, and so had the stargates;
 * now each book is one somebody made (src/pass/books.ts). If any of those is
 * in somebody's pass, this stops the build, and the site stays as it is
 * until it's decided what becomes of it.
 */
export async function up({ db, payload }: MigrateUpArgs): Promise<void> {
  const { rows } = await db.execute(sql`SELECT count(*)::int AS "all", count(*) FILTER (WHERE "holder_id" IS NOT NULL AND "key" NOT LIKE 'book-%')::int AS "held" FROM "held_books"`)
  const { all, held } = rows[0] as { all: number; held: number }
  if (held) throw new Error(`[books are made] ${held} of the books that made themselves are in somebody's pass. Nothing was changed.`)
  payload.logger.info(`[books are made] none of the books that made themselves is in anybody's pass (${all} kept in all)`)
}

export async function down(_: MigrateDownArgs): Promise<void> {}
