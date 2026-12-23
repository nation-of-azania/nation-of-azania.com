import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_companies_state" AS ENUM('asked', 'registered', 'refused', 'closed', 'struck');
  CREATE TYPE "public"."enum_companies_trade" AS ENUM('food', 'farming', 'mining', 'timber', 'building', 'tools', 'magic', 'goods', 'fashion', 'transport', 'press', 'leisure', 'services', 'holding', 'other');
  CREATE TYPE "public"."enum_companies_awning" AS ENUM('sea', 'lamp', 'sky', 'deep', 'coral', 'blossom', 'leaf', 'clay', 'plum');
  CREATE TYPE "public"."enum_companies_sign" AS ENUM('sun', 'bread', 'cup', 'wheat', 'fish', 'egg', 'pickaxe', 'gem', 'axe', 'log', 'brick', 'hammer', 'sword', 'shield', 'bottle', 'book', 'lantern', 'flower', 'thread', 'cart', 'chest', 'key');
  CREATE TYPE "public"."enum_company_ties_kind" AS ENUM('owner', 'staff');
  ALTER TYPE "public"."enum_places_category" ADD VALUE 'chestshop' BEFORE 'market';
  ALTER TYPE "public"."enum__places_v_version_category" ADD VALUE 'chestshop' BEFORE 'market';
  CREATE TABLE "companies" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"name_key" varchar,
  	"slug" varchar NOT NULL,
  	"state" "enum_companies_state" DEFAULT 'asked' NOT NULL,
  	"reason" varchar,
  	"motto" varchar,
  	"about" varchar,
  	"trade" "enum_companies_trade" DEFAULT 'other' NOT NULL,
  	"awning" "enum_companies_awning" DEFAULT 'sea' NOT NULL,
  	"sign" "enum_companies_sign" DEFAULT 'sun' NOT NULL,
  	"town" varchar,
  	"town_key" varchar,
  	"keeper_id" integer,
  	"offered_to" varchar,
  	"registered_at" timestamp(3) with time zone,
  	"closed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "company_ties" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"company_id" integer NOT NULL,
  	"kind" "enum_company_ties_kind" DEFAULT 'owner' NOT NULL,
  	"player" varchar,
  	"holder_id" integer,
  	"share" numeric,
  	"role" varchar,
  	"agreed" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "places" ADD COLUMN "wares" jsonb;
  ALTER TABLE "places" ADD COLUMN "company_id" integer;
  ALTER TABLE "_places_v" ADD COLUMN "version_wares" jsonb;
  ALTER TABLE "_places_v" ADD COLUMN "version_company_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "companies_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "company_ties_id" integer;
  ALTER TABLE "companies" ADD CONSTRAINT "companies_keeper_id_users_id_fk" FOREIGN KEY ("keeper_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "company_ties" ADD CONSTRAINT "company_ties_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "company_ties" ADD CONSTRAINT "company_ties_holder_id_companies_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "companies_name_key_idx" ON "companies" USING btree ("name_key");
  CREATE UNIQUE INDEX "companies_slug_idx" ON "companies" USING btree ("slug");
  CREATE INDEX "companies_state_idx" ON "companies" USING btree ("state");
  CREATE INDEX "companies_town_key_idx" ON "companies" USING btree ("town_key");
  CREATE INDEX "companies_keeper_idx" ON "companies" USING btree ("keeper_id");
  CREATE INDEX "companies_updated_at_idx" ON "companies" USING btree ("updated_at");
  CREATE INDEX "companies_created_at_idx" ON "companies" USING btree ("created_at");
  CREATE INDEX "company_ties_company_idx" ON "company_ties" USING btree ("company_id");
  CREATE INDEX "company_ties_player_idx" ON "company_ties" USING btree ("player");
  CREATE INDEX "company_ties_holder_idx" ON "company_ties" USING btree ("holder_id");
  CREATE INDEX "company_ties_agreed_idx" ON "company_ties" USING btree ("agreed");
  CREATE INDEX "company_ties_updated_at_idx" ON "company_ties" USING btree ("updated_at");
  CREATE INDEX "company_ties_created_at_idx" ON "company_ties" USING btree ("created_at");
  ALTER TABLE "places" ADD CONSTRAINT "places_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_places_v" ADD CONSTRAINT "_places_v_version_company_id_companies_id_fk" FOREIGN KEY ("version_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_companies_fk" FOREIGN KEY ("companies_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_company_ties_fk" FOREIGN KEY ("company_ties_id") REFERENCES "public"."company_ties"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "places_company_idx" ON "places" USING btree ("company_id");
  CREATE INDEX "_places_v_version_version_company_idx" ON "_places_v" USING btree ("version_company_id");
  CREATE INDEX "payload_locked_documents_rels_companies_id_idx" ON "payload_locked_documents_rels" USING btree ("companies_id");
  CREATE INDEX "payload_locked_documents_rels_company_ties_id_idx" ON "payload_locked_documents_rels" USING btree ("company_ties_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "companies" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "company_ties" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "places" DROP CONSTRAINT "places_company_id_companies_id_fk";
  
  ALTER TABLE "_places_v" DROP CONSTRAINT "_places_v_version_company_id_companies_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_companies_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_company_ties_fk";
  
  UPDATE "places" SET "category" = 'shop' WHERE "category" = 'chestshop';
  UPDATE "_places_v" SET "version_category" = 'shop' WHERE "version_category" = 'chestshop';
  ALTER TABLE "places" ALTER COLUMN "category" SET DATA TYPE text;
  ALTER TABLE "places" ALTER COLUMN "category" SET DEFAULT 'landmark'::text;
  DROP TYPE "public"."enum_places_category";
  CREATE TYPE "public"."enum_places_category" AS ENUM('restaurant', 'cafe', 'bar', 'bakery', 'shop', 'market', 'bank', 'hotel', 'townhall', 'government', 'embassy', 'court', 'post', 'museum', 'casino', 'library', 'theatre', 'worship', 'monument', 'castle', 'school', 'hospital', 'station', 'port', 'airfield', 'portal', 'stargate', 'park', 'viewpoint', 'beach', 'nature', 'danger', 'farm', 'mine', 'workshop', 'smithy', 'warehouse', 'forestry', 'district', 'residence', 'landmark', 'other');
  ALTER TABLE "places" ALTER COLUMN "category" SET DEFAULT 'landmark'::"public"."enum_places_category";
  ALTER TABLE "places" ALTER COLUMN "category" SET DATA TYPE "public"."enum_places_category" USING "category"::"public"."enum_places_category";
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DATA TYPE text;
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DEFAULT 'landmark'::text;
  DROP TYPE "public"."enum__places_v_version_category";
  CREATE TYPE "public"."enum__places_v_version_category" AS ENUM('restaurant', 'cafe', 'bar', 'bakery', 'shop', 'market', 'bank', 'hotel', 'townhall', 'government', 'embassy', 'court', 'post', 'museum', 'casino', 'library', 'theatre', 'worship', 'monument', 'castle', 'school', 'hospital', 'station', 'port', 'airfield', 'portal', 'stargate', 'park', 'viewpoint', 'beach', 'nature', 'danger', 'farm', 'mine', 'workshop', 'smithy', 'warehouse', 'forestry', 'district', 'residence', 'landmark', 'other');
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DEFAULT 'landmark'::"public"."enum__places_v_version_category";
  ALTER TABLE "_places_v" ALTER COLUMN "version_category" SET DATA TYPE "public"."enum__places_v_version_category" USING "version_category"::"public"."enum__places_v_version_category";
  DROP INDEX "places_company_idx";
  DROP INDEX "_places_v_version_version_company_idx";
  DROP INDEX "payload_locked_documents_rels_companies_id_idx";
  DROP INDEX "payload_locked_documents_rels_company_ties_id_idx";
  ALTER TABLE "places" DROP COLUMN "wares";
  ALTER TABLE "places" DROP COLUMN "company_id";
  ALTER TABLE "_places_v" DROP COLUMN "version_wares";
  ALTER TABLE "_places_v" DROP COLUMN "version_company_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "companies_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "company_ties_id";
  DROP TABLE "company_ties" CASCADE;
  DROP TABLE "companies" CASCADE;
  DROP TYPE "public"."enum_companies_state";
  DROP TYPE "public"."enum_companies_trade";
  DROP TYPE "public"."enum_companies_awning";
  DROP TYPE "public"."enum_companies_sign";
  DROP TYPE "public"."enum_company_ties_kind";`)
}
