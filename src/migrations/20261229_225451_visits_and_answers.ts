import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** The place's answer to a review, and stamps of events (Reviews, Stamps). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_stamps_category" ADD VALUE 'event';
  ALTER TABLE "reviews" ADD COLUMN "reply_hidden" boolean DEFAULT false;
  ALTER TABLE "reviews" ADD COLUMN "reply" varchar;
  ALTER TABLE "reviews" ADD COLUMN "replied_at" timestamp(3) with time zone;
  ALTER TABLE "reviews" ADD COLUMN "replied_by_id" integer;
  ALTER TABLE "stamps" ADD COLUMN "event_id" integer;
  ALTER TABLE "reviews" ADD CONSTRAINT "reviews_replied_by_id_users_id_fk" FOREIGN KEY ("replied_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "stamps" ADD CONSTRAINT "stamps_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "reviews_replied_by_idx" ON "reviews" USING btree ("replied_by_id");
  CREATE INDEX "stamps_event_idx" ON "stamps" USING btree ("event_id");
  CREATE UNIQUE INDEX "holder_event_idx" ON "stamps" USING btree ("holder_id","event_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "reviews" DROP CONSTRAINT "reviews_replied_by_id_users_id_fk";
  
  ALTER TABLE "stamps" DROP CONSTRAINT "stamps_event_id_events_id_fk";
  
  DELETE FROM "stamps" WHERE "category" = 'event';
  ALTER TABLE "stamps" ALTER COLUMN "category" SET DATA TYPE text;
  DROP TYPE "public"."enum_stamps_category";
  CREATE TYPE "public"."enum_stamps_category" AS ENUM('restaurant', 'cafe', 'bar', 'bakery', 'shop', 'market', 'bank', 'hotel', 'townhall', 'government', 'embassy', 'court', 'post', 'museum', 'casino', 'library', 'theatre', 'worship', 'monument', 'castle', 'school', 'hospital', 'station', 'port', 'airfield', 'portal', 'stargate', 'park', 'viewpoint', 'beach', 'nature', 'danger', 'farm', 'mine', 'workshop', 'smithy', 'warehouse', 'forestry', 'district', 'residence', 'landmark', 'other');
  ALTER TABLE "stamps" ALTER COLUMN "category" SET DATA TYPE "public"."enum_stamps_category" USING "category"::"public"."enum_stamps_category";
  DROP INDEX "reviews_replied_by_idx";
  DROP INDEX "stamps_event_idx";
  DROP INDEX "holder_event_idx";
  ALTER TABLE "reviews" DROP COLUMN "reply_hidden";
  ALTER TABLE "reviews" DROP COLUMN "reply";
  ALTER TABLE "reviews" DROP COLUMN "replied_at";
  ALTER TABLE "reviews" DROP COLUMN "replied_by_id";
  ALTER TABLE "stamps" DROP COLUMN "event_id";`)
}
