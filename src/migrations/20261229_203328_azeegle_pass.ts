import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_stamps_category" AS ENUM('restaurant', 'cafe', 'bar', 'bakery', 'shop', 'market', 'bank', 'hotel', 'townhall', 'government', 'embassy', 'court', 'post', 'museum', 'casino', 'library', 'theatre', 'worship', 'monument', 'castle', 'school', 'hospital', 'station', 'port', 'airfield', 'portal', 'stargate', 'park', 'viewpoint', 'beach', 'nature', 'danger', 'farm', 'mine', 'workshop', 'smithy', 'warehouse', 'forestry', 'district', 'residence', 'landmark', 'other');
  CREATE TABLE "stamps" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"holder_id" integer,
  	"place_id" integer,
  	"name" varchar NOT NULL,
  	"category" "enum_stamps_category" NOT NULL,
  	"town" varchar,
  	"on" varchar NOT NULL,
  	"first" boolean DEFAULT false
  );
  
  ALTER TABLE "users" ADD COLUMN "pass_shown" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "stamps_id" integer;
  ALTER TABLE "stamps" ADD CONSTRAINT "stamps_holder_id_users_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "stamps" ADD CONSTRAINT "stamps_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "stamps_holder_idx" ON "stamps" USING btree ("holder_id");
  CREATE INDEX "stamps_place_idx" ON "stamps" USING btree ("place_id");
  CREATE UNIQUE INDEX "holder_place_idx" ON "stamps" USING btree ("holder_id","place_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_stamps_fk" FOREIGN KEY ("stamps_id") REFERENCES "public"."stamps"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_stamps_id_idx" ON "payload_locked_documents_rels" USING btree ("stamps_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "stamps" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "stamps" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_stamps_fk";
  
  DROP INDEX "payload_locked_documents_rels_stamps_id_idx";
  ALTER TABLE "users" DROP COLUMN "pass_shown";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "stamps_id";
  DROP TYPE "public"."enum_stamps_category";`)
}
