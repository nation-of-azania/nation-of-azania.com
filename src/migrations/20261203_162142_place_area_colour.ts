import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_places_area_colour" AS ENUM('white', 'yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'teal', 'green', 'black');
  CREATE TYPE "public"."enum__places_v_version_area_colour" AS ENUM('white', 'yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'teal', 'green', 'black');
  ALTER TABLE "places" ADD COLUMN "area_colour" "enum_places_area_colour";
  ALTER TABLE "_places_v" ADD COLUMN "version_area_colour" "enum__places_v_version_area_colour";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "places" DROP COLUMN "area_colour";
  ALTER TABLE "_places_v" DROP COLUMN "version_area_colour";
  DROP TYPE "public"."enum_places_area_colour";
  DROP TYPE "public"."enum__places_v_version_area_colour";`)
}
