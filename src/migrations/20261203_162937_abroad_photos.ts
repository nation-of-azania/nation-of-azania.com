import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_abroad_photos_kind" AS ENUM('town', 'nation');
  CREATE TABLE "abroad_photos" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kind" "enum_abroad_photos_kind" NOT NULL,
  	"key" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "abroad_photos_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "abroad_photos_id" integer;
  ALTER TABLE "abroad_photos_rels" ADD CONSTRAINT "abroad_photos_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."abroad_photos"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "abroad_photos_rels" ADD CONSTRAINT "abroad_photos_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "abroad_photos_updated_at_idx" ON "abroad_photos" USING btree ("updated_at");
  CREATE INDEX "abroad_photos_created_at_idx" ON "abroad_photos" USING btree ("created_at");
  CREATE UNIQUE INDEX "kind_key_idx" ON "abroad_photos" USING btree ("kind","key");
  CREATE INDEX "abroad_photos_rels_order_idx" ON "abroad_photos_rels" USING btree ("order");
  CREATE INDEX "abroad_photos_rels_parent_idx" ON "abroad_photos_rels" USING btree ("parent_id");
  CREATE INDEX "abroad_photos_rels_path_idx" ON "abroad_photos_rels" USING btree ("path");
  CREATE INDEX "abroad_photos_rels_media_id_idx" ON "abroad_photos_rels" USING btree ("media_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_abroad_photos_fk" FOREIGN KEY ("abroad_photos_id") REFERENCES "public"."abroad_photos"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_abroad_photos_id_idx" ON "payload_locked_documents_rels" USING btree ("abroad_photos_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "abroad_photos" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "abroad_photos_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "abroad_photos" CASCADE;
  DROP TABLE "abroad_photos_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_abroad_photos_fk";
  
  DROP INDEX "payload_locked_documents_rels_abroad_photos_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "abroad_photos_id";
  DROP TYPE "public"."enum_abroad_photos_kind";`)
}
