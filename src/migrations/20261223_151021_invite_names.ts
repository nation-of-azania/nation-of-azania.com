import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "invites" ALTER COLUMN "note" DROP NOT NULL;
  ALTER TABLE "invites" ADD COLUMN "player" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "invites" ALTER COLUMN "note" SET NOT NULL;
  ALTER TABLE "invites" DROP COLUMN "player";`)
}
