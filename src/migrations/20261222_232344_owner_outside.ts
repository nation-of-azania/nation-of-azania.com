import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "places" ADD COLUMN "owner_outside" boolean DEFAULT false;
  ALTER TABLE "_places_v" ADD COLUMN "version_owner_outside" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "places" DROP COLUMN "owner_outside";
  ALTER TABLE "_places_v" DROP COLUMN "version_owner_outside";`)
}
