import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Cartography ranks (src/maps/cartography.ts) replace the one "Cartographer"
 * box on an account: none, their own towns, all of Azania's towns, and
 * international and outside bounds. Whoever had the box ticked could draw
 * anywhere, so they take the top rank. NoNamePlusEis is given the top rank
 * too, as asked (by username, else by Minecraft name; any case).
 */

const NAME = 'nonamepluseis'

const rowsOf = (result: unknown): unknown[] => ((result as { rows?: unknown[] } | null)?.rows ?? [])

export async function up({ db, payload }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_cartography" AS ENUM('none', 'town', 'nation', 'world');
  ALTER TABLE "users" ADD COLUMN "cartography" "enum_users_cartography" DEFAULT 'none';`)
  const moved = rowsOf(await db.execute(sql`UPDATE "users" SET "cartography" = 'world' WHERE "cartographer" = true RETURNING "id";`))
  payload.logger.info(`[cartography] ${moved.length} cartographer${moved.length === 1 ? '' : 's'} moved to the top rank`)
  let named = rowsOf(await db.execute(sql`UPDATE "users" SET "cartography" = 'world' WHERE lower("username") = ${NAME} RETURNING "id";`))
  if (!named.length) {
    named = rowsOf(await db.execute(sql`UPDATE "users" SET "cartography" = 'world' WHERE lower("minecraft_name") = ${NAME} RETURNING "id";`))
  }
  payload.logger.info(
    named.length ? `[cartography] ${NAME}: international and outside bounds` : `[cartography] no account named ${NAME}; set their rank under Users → Azania Maps`,
  )
  await db.execute(sql`ALTER TABLE "users" DROP COLUMN "cartographer";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users" ADD COLUMN "cartographer" boolean DEFAULT false;
  UPDATE "users" SET "cartographer" = true WHERE "cartography" = 'world';
  ALTER TABLE "users" DROP COLUMN "cartography";
  DROP TYPE "public"."enum_users_cartography";`)
}
