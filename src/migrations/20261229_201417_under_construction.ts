import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "places" ADD COLUMN "under_construction" boolean DEFAULT false;
  ALTER TABLE "_places_v" ADD COLUMN "version_under_construction" boolean DEFAULT false;
  ALTER TABLE "roads" ADD COLUMN "built" jsonb;
  ALTER TABLE "roads" ADD COLUMN "open_ended" boolean DEFAULT false;
  ALTER TABLE "roads" ADD COLUMN "widths" jsonb;
  ALTER TABLE "_roads_v" ADD COLUMN "version_built" jsonb;
  ALTER TABLE "_roads_v" ADD COLUMN "version_open_ended" boolean DEFAULT false;
  ALTER TABLE "_roads_v" ADD COLUMN "version_widths" jsonb;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "places" DROP COLUMN "under_construction";
  ALTER TABLE "_places_v" DROP COLUMN "version_under_construction";
  ALTER TABLE "roads" DROP COLUMN "built";
  ALTER TABLE "roads" DROP COLUMN "open_ended";
  ALTER TABLE "roads" DROP COLUMN "widths";
  ALTER TABLE "_roads_v" DROP COLUMN "version_built";
  ALTER TABLE "_roads_v" DROP COLUMN "version_open_ended";
  ALTER TABLE "_roads_v" DROP COLUMN "version_widths";`)
}
