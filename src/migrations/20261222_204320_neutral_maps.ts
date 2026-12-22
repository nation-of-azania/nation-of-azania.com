import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_places_category" ADD VALUE 'casino' BEFORE 'library';
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'stargate' BEFORE 'park';
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'nature' BEFORE 'farm';
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'danger' BEFORE 'farm';
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'smithy' BEFORE 'residence';
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'warehouse' BEFORE 'residence';
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'forestry' BEFORE 'residence';
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'district' BEFORE 'residence';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'casino' BEFORE 'library';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'stargate' BEFORE 'park';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'nature' BEFORE 'farm';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'danger' BEFORE 'farm';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'smithy' BEFORE 'residence';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'warehouse' BEFORE 'residence';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'forestry' BEFORE 'residence';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'district' BEFORE 'residence';
  CREATE TABLE "articles_nations" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar
  );
  
  CREATE TABLE "_articles_v_version_nations" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"_uuid" varchar
  );
  
  ALTER TABLE "azania_maps_relations" ADD COLUMN "statement_id" integer;
  ALTER TABLE "articles_nations" ADD CONSTRAINT "articles_nations_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_articles_v_version_nations" ADD CONSTRAINT "_articles_v_version_nations_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_articles_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "articles_nations_order_idx" ON "articles_nations" USING btree ("_order");
  CREATE INDEX "articles_nations_parent_id_idx" ON "articles_nations" USING btree ("_parent_id");
  CREATE INDEX "articles_nations_name_idx" ON "articles_nations" USING btree ("name");
  CREATE INDEX "_articles_v_version_nations_order_idx" ON "_articles_v_version_nations" USING btree ("_order");
  CREATE INDEX "_articles_v_version_nations_parent_id_idx" ON "_articles_v_version_nations" USING btree ("_parent_id");
  CREATE INDEX "_articles_v_version_nations_name_idx" ON "_articles_v_version_nations" USING btree ("name");
  ALTER TABLE "azania_maps_relations" ADD CONSTRAINT "azania_maps_relations_statement_id_articles_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "azania_maps_relations_statement_idx" ON "azania_maps_relations" USING btree ("statement_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "articles_nations" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_articles_v_version_nations" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "articles_nations" CASCADE;
  DROP TABLE "_articles_v_version_nations" CASCADE;
  ALTER TABLE "azania_maps_relations" DROP CONSTRAINT "azania_maps_relations_statement_id_articles_id_fk";
  
  ALTER TABLE "places" ALTER COLUMN "category" SET DATA TYPE text;
  ALTER TABLE "places" ALTER COLUMN "category" SET DEFAULT 'landmark'::text;
  DROP TYPE "public"."enum_places_category";
  CREATE TYPE "public"."enum_places_category" AS ENUM('restaurant', 'cafe', 'bar', 'bakery', 'shop', 'market', 'bank', 'hotel', 'townhall', 'government', 'embassy', 'court', 'post', 'museum', 'library', 'theatre', 'worship', 'monument', 'castle', 'school', 'hospital', 'station', 'port', 'airfield', 'portal', 'park', 'viewpoint', 'beach', 'farm', 'mine', 'workshop', 'residence', 'landmark', 'other');
  ALTER TABLE "places" ALTER COLUMN "category" SET DEFAULT 'landmark'::"public"."enum_places_category";
  ALTER TABLE "places" ALTER COLUMN "category" SET DATA TYPE "public"."enum_places_category" USING "category"::"public"."enum_places_category";
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DATA TYPE text;
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DEFAULT 'landmark'::text;
  DROP TYPE "public"."enum__places_v_version_category";
  CREATE TYPE "public"."enum__places_v_version_category" AS ENUM('restaurant', 'cafe', 'bar', 'bakery', 'shop', 'market', 'bank', 'hotel', 'townhall', 'government', 'embassy', 'court', 'post', 'museum', 'library', 'theatre', 'worship', 'monument', 'castle', 'school', 'hospital', 'station', 'port', 'airfield', 'portal', 'park', 'viewpoint', 'beach', 'farm', 'mine', 'workshop', 'residence', 'landmark', 'other');
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DEFAULT 'landmark'::"public"."enum__places_v_version_category";
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DATA TYPE "public"."enum__places_v_version_category" USING "version_category"::"public"."enum__places_v_version_category";
  DROP INDEX "azania_maps_relations_statement_idx";
  ALTER TABLE "azania_maps_relations" DROP COLUMN "statement_id";`)
}
