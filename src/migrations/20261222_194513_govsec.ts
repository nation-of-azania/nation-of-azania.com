import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_clearance" AS ENUM('none', 'analyst');
  CREATE TABLE "users_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "govsec_days" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"day" varchar NOT NULL,
  	"read" varchar,
  	"sightings" jsonb,
  	"counts" jsonb,
  	"towns" jsonb
  );
  
  CREATE TABLE "govsec" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"report" jsonb,
  	"made_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "users" ADD COLUMN "clearance" "enum_users_clearance" DEFAULT 'none';
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "govsec_days_id" integer;
  ALTER TABLE "users_texts" ADD CONSTRAINT "users_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "users_texts_order_parent" ON "users_texts" USING btree ("order","parent_id");
  CREATE UNIQUE INDEX "govsec_days_day_idx" ON "govsec_days" USING btree ("day");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_govsec_days_fk" FOREIGN KEY ("govsec_days_id") REFERENCES "public"."govsec_days"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_govsec_days_id_idx" ON "payload_locked_documents_rels" USING btree ("govsec_days_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "govsec_days" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "govsec" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "users_texts" CASCADE;
  DROP TABLE "govsec_days" CASCADE;
  DROP TABLE "govsec" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_govsec_days_fk";
  
  DROP INDEX "payload_locked_documents_rels_govsec_days_id_idx";
  ALTER TABLE "users" DROP COLUMN "clearance";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "govsec_days_id";
  DROP TYPE "public"."enum_users_clearance";`)
}
