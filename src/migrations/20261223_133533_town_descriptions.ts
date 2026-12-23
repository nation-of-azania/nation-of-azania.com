import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "abroad_photos" ADD COLUMN "about" varchar;
  ALTER TABLE "abroad_photos" ADD COLUMN "about_by_id" integer;
  ALTER TABLE "abroad_photos" ADD CONSTRAINT "abroad_photos_about_by_id_users_id_fk" FOREIGN KEY ("about_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "abroad_photos_about_by_idx" ON "abroad_photos" USING btree ("about_by_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "abroad_photos" DROP CONSTRAINT "abroad_photos_about_by_id_users_id_fk";
  
  DROP INDEX "abroad_photos_about_by_idx";
  ALTER TABLE "abroad_photos" DROP COLUMN "about";
  ALTER TABLE "abroad_photos" DROP COLUMN "about_by_id";`)
}
